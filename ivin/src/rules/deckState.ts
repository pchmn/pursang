export type DeckState =
  | { readonly state: "starting" }
  | { readonly state: "ready"; readonly url: string }
  | { readonly state: "failed"; readonly message: string }
