import type { Shown } from "./rules/device.ts"
import type { DeckState } from "./rules/deckState.ts"

declare module "@ivin/plugin-api/server" {
  interface PluginMethods {
    readonly "simdeck.open": { readonly args: Record<string, never>; readonly result: DeckState }
    readonly "simdeck.show": { readonly args: { readonly device: string; readonly mode?: "light" | "full" }; readonly result: Shown }
    readonly "simdeck.release": { readonly args: Record<string, never>; readonly result: null }
  }
}
