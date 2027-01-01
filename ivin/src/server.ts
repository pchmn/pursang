import { defineServer, MethodError } from "@ivin/plugin-api/server"
import { makeDeck } from "./deck.ts"
import "./methods.ts"
import { showDevice } from "./show.ts"

const NO_ARGS = { type: "object", properties: {}, additionalProperties: false }

export const activate = defineServer((ctx) => {
  const deck = makeDeck(ctx)

  ctx.methods.register<"pursang.open">(
    "open",
    {
      description:
        "Starts the pursang server and returns at once { state: 'starting' }, { state: 'ready', url } or { state: 'failed', message }. Call it again until it is ready.",
      args: NO_ARGS,
    },
    (_args, { caller }) => {
      if (caller.kind === "window" || caller.kind === "plugin") deck.hold()
      return deck.open()
    },
  )

  ctx.methods.register<"pursang.show">(
    "show",
    {
      description:
        "Starts an iOS simulator or Android emulator and shows its screen in Pursang, beside the session. Use it whenever you need a device or the user asks to see an app on one, also when the device already runs, instead of `simctl boot`, `emulator`, or opening Simulator.app or Pursang.app. Waits until the device is on, up to 3 minutes. Returns { platform, name, target }: pass `target` to `xcrun simctl <command> <target>` on iOS, or to `adb -s <target>` on Android, never `booted`, since other devices may run. It does not install or open an app.",
      args: {
        type: "object",
        properties: {
          device: {
            type: "string",
            minLength: 1,
            description: "\"ios\" or \"android\" for the device that runs, else the user's usual one; or a device's name.",
          },
          mode: {
            enum: ["light", "full"],
            description: "Light by default. Use full only when light mode breaks what you test. A device that runs keeps its mode.",
          },
        },
        required: ["device"],
        additionalProperties: false,
      },
      agentTool: true,
    },
    ({ device, mode }, { caller, signal }) => {
      const sessionId = "sessionId" in caller ? caller.sessionId : null
      if (sessionId === null) throw new MethodError("no_session", "Call it from a session of ivin.")
      return showDevice(ctx, deck, sessionId, device, mode ?? "light", signal).catch((error: unknown) => {
        deck.releaseUnlessHeld()
        throw error
      })
    },
  )

  ctx.methods.register<"pursang.release">(
    "release",
    { description: "Stops the pursang server after 30 s, unless pursang.open is called before; the devices keep running. Returns null.", args: NO_ARGS },
    () => {
      deck.release()
      return null
    },
  )
})
