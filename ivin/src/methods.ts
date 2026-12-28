import type { Shown } from "./rules/device.ts"
import type { DeckState } from "./rules/deckState.ts"

declare module "@ivin/plugin-api/server" {
  interface PluginMethods {
    readonly "pursang.open": { readonly args: Record<string, never>; readonly result: DeckState }
    readonly "pursang.show": { readonly args: { readonly device: string; readonly mode?: "light" | "full" }; readonly result: Shown }
    readonly "pursang.release": { readonly args: Record<string, never>; readonly result: null }
  }
}
