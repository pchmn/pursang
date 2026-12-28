import { defineServer, MethodError } from "@ivin/plugin-api/server"
import { makeDeck } from "./deck.ts"
import "./methods.ts"
import { showDevice } from "./show.ts"

const NO_ARGS = { type: "object", properties: {}, additionalProperties: false }

export const activate = defineServer((ctx) => {
  const deck = makeDeck(ctx)

  ctx.methods.register<"simdeck.open">(
    "open",
    {
      description:
        "Starts the simdeck server and returns at once { state: 'starting' }, { state: 'ready', url } or { state: 'failed', message }. Call it again until it is ready.",
      args: NO_ARGS,
    },
    (_args, { caller }) => {
      if (caller.kind === "window" || caller.kind === "plugin") deck.hold()
      return deck.open()
    },
  )

  ctx.methods.register<"simdeck.show">(
    "show",
    {
      description:
        "Opens simdeck beside the caller's session on a device's screen, starts the device if it is off, light by default, and waits until it is on. `device` is a name, or \"ios\" or \"android\" for the one that runs, else the user's usual one. A device that runs keeps its mode. Returns { platform, name, target }, `target` being the simulator's UDID or the emulator's adb serial.",
      args: {
        type: "object",
        properties: { device: { type: "string", minLength: 1 }, mode: { enum: ["light", "full"] } },
        required: ["device"],
        additionalProperties: false,
      },
    },
    ({ device, mode }, { caller }) => {
      const sessionId = "sessionId" in caller ? caller.sessionId : null
      if (sessionId === null) throw new MethodError("no_session", "Call it from a session of ivin.")
      return showDevice(ctx, deck, sessionId, device, mode ?? "light").catch((error: unknown) => {
        deck.releaseUnlessHeld()
        throw error
      })
    },
  )

  ctx.methods.register<"simdeck.release">(
    "release",
    { description: "Stops the simdeck server after 30 s, unless simdeck.open is called before; the devices keep running. Returns null.", args: NO_ARGS },
    () => {
      deck.release()
      return null
    },
  )
})
