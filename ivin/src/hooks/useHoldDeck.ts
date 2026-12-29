import { useCallMethod, useKeepWebPage, type ViewLive, type ViewProps } from "@ivin/plugin-api/ui"
import { useEffect } from "react"
import { deckWatch } from "../deckWatch.ts"
import { pageKeyOf } from "../rules/pageKey.ts"
import { useDeck } from "./useDeck.ts"

const LIVE: ViewLive = {}

// ivin mounts it for every open view, on screen or not: the server stops once the last one closes.
export const useHoldDeck = ({ sessionId }: Pick<ViewProps, "sessionId">): ViewLive => {
  const { deck } = useDeck()
  useKeepWebPage(pageKeyOf(sessionId, deck.state === "ready" ? deck.url : null))
  const call = useCallMethod()
  useEffect(() => deckWatch.hold(call), [call])
  return LIVE
}
