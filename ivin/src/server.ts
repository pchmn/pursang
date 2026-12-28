import { defineServer } from "@ivin/plugin-api/server"
import { makeDeck } from "./deck.ts"
import "./methods.ts"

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
    () => deck.open(),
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
