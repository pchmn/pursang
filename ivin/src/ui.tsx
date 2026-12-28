import { defineUi } from "@ivin/plugin-api/ui"
import { useHoldDeck } from "./hooks/useHoldDeck.ts"
import "./methods.ts"
import { DeckView } from "./ui/DeckView.tsx"
import { OpenCommand } from "./ui/OpenCommand.tsx"
import { PhoneIcon } from "./ui/PhoneIcon.tsx"

export const activate = defineUi((ctx) => {
  ctx.views.register("devices", { component: DeckView, useLive: useHoldDeck, icon: () => <PhoneIcon /> })
  ctx.commands.register("simdeck.open", { title: "Open simdeck" })
  ctx.slots.add("window.overlay", () => <OpenCommand notify={ctx.notify} />, { name: "commands" })
  ctx.sessionActions.add({ title: "simdeck", icon: PhoneIcon, command: "simdeck.open" })
})
