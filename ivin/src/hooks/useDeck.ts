import { useCallMethod } from "@ivin/plugin-api/ui"
import { useCallback, useSyncExternalStore } from "react"
import { deckWatch } from "../deckWatch.ts"

export const useDeck = () => {
  const call = useCallMethod()
  const deck = useSyncExternalStore(deckWatch.subscribe, deckWatch.read)
  const retry = useCallback(() => deckWatch.retry(call), [call])
  return { deck, retry }
}
