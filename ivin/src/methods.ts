import type { DeckState } from "./rules/deckState.ts"

declare module "@ivin/plugin-api/server" {
  interface PluginMethods {
    readonly "simdeck.open": { readonly args: Record<string, never>; readonly result: DeckState }
    readonly "simdeck.release": { readonly args: Record<string, never>; readonly result: null }
  }
}
