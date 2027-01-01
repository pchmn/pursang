import { defineUi } from "@ivin/plugin-api/ui"
import { useHoldDeck } from "./hooks/useHoldDeck.ts"
import "./methods.ts"
import { SHOW_WORDS } from "./rules/showWords.ts"
import { DeckView } from "./ui/DeckView.tsx"
import { OpenCommand } from "./ui/OpenCommand.tsx"
import { PhoneIcon } from "./ui/PhoneIcon.tsx"

export const activate = defineUi((ctx) => {
  ctx.views.register("devices", { component: DeckView, useLive: useHoldDeck, icon: () => <PhoneIcon /> })
  ctx.agentTools.describe("show", SHOW_WORDS)
  ctx.commands.register("pursang.open", { title: "Open Pursang" })
  ctx.slots.add("window.overlay", () => <OpenCommand notify={ctx.notify} />, { name: "commands" })
  ctx.sessionActions.add({ title: "Pursang", icon: PhoneIcon, command: "pursang.open" })
})
