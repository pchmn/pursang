import { MethodError, type ServerContext } from "@ivin/plugin-api/server"
import type { makeDeck } from "./deck.ts"
import { pickDevice, type Device, type Shown } from "./rules/device.ts"

const POLL_MS = 300
const START_LIMIT_MS = 180_000

interface Listing {
  readonly devices: Device[]
  readonly loading: boolean
  readonly turn: number
  readonly checked: number
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Opens pursang in the session on `wanted`'s screen, starts the device if it is off, and waits until it is on. */
export const showDevice = async (
  ctx: ServerContext,
  deck: ReturnType<typeof makeDeck>,
  sessionId: string,
  wanted: string,
  mode: "light" | "full",
  signal: AbortSignal,
): Promise<Shown> => {
  const end = Date.now() + START_LIMIT_MS
  const inTime = async () => {
    signal.throwIfAborted()
    if (Date.now() > end) throw new MethodError("not_started", `${wanted} is not on after ${START_LIMIT_MS / 1000} s.`)
    await pause(POLL_MS)
  }

  let state = deck.open()
  while (state.state === "starting") {
    await inTime()
    state = deck.open()
  }
  if (state.state === "failed") throw new MethodError("not_started", state.message)
  const { origin, hash } = new URL(state.url)
  const token = new URLSearchParams(hash.slice(1)).get("token") ?? ""

  const ask = async (path: string, body?: unknown) => {
    const answer = await ctx.fetch(`${origin}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
    })
    // 409: something else already acts on the device, which the wait below follows.
    if (!answer.ok && answer.status !== 409) throw new MethodError("refused", `pursang answered ${answer.status} to ${path}.`)
    return answer
  }
  const read = async () => (await (await ask("/api/devices")).json()) as Listing

  // The first answer can date from before a device stopped: it only asks for a new reading.
  const { turn } = await read()
  let listing = await read()
  while (listing.loading || listing.checked <= turn) {
    await inTime()
    listing = await read()
  }
  const usual = {
    ios: (await ctx.settings.get<string>("iosDevice")) ?? "",
    android: (await ctx.settings.get<string>("androidDevice")) ?? "",
  }
  const device = pickDevice(listing.devices, wanted, usual)
  if (device === undefined) {
    throw new MethodError("no_device", `No device "${wanted}". There are: ${listing.devices.map(({ name }) => name).join(", ")}.`)
  }

  const path = `/api/devices/${device.platform}/${encodeURIComponent(device.id)}`
  if (!device.running && device.busy === null) await ask(`${path}/start`, { mode, window: false })
  await ask(`/api/pages/${encodeURIComponent(sessionId)}/screens`, { platform: device.platform, id: device.id })
  await ctx.views.open(sessionId, "pursang/devices", {})

  for (;;) {
    const now = (await read()).devices.find(({ id }) => id === device.id)
    if (now?.running && now.busy === null) break
    if (now?.error && now.busy === null) throw new MethodError("not_started", now.error)
    await inTime()
  }
  return { platform: device.platform, name: device.name, target: device.platform === "ios" ? device.id : await serialOf(ctx, device.id) }
}

const serialOf = async (ctx: ServerContext, avd: string) => {
  const { stdout } = await ctx.exec("adb", ["devices"])
  for (const [serial] of stdout.matchAll(/^emulator-\d+(?=\s+device$)/gm)) {
    const name = await ctx.exec("adb", ["-s", serial, "emu", "avd", "name"])
    if (name.stdout.split(/\r?\n/)[0] === avd) return serial
  }
  throw new MethodError("not_started", `adb does not see ${avd}.`)
}
