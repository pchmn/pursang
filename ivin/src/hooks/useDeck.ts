import { useCallMethod } from "@ivin/plugin-api/ui"
import { useCallback, useEffect, useState } from "react"
import type { DeckState } from "../rules/deckState.ts"

const POLL_MS = 150

export const useDeck = () => {
  const call = useCallMethod()
  const [deck, setDeck] = useState<DeckState>({ state: "starting" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let ended = false
    const poll = async () => {
      const answer = await call("simdeck.open", {})
      if (ended) return
      const next: DeckState = "value" in answer ? answer.value : { state: "failed", message: answer.failure }
      setDeck(next)
      if (next.state === "starting") timer = setTimeout(() => void poll(), POLL_MS)
    }
    void poll()
    return () => {
      ended = true
      clearTimeout(timer)
    }
  }, [call, attempt])

  const retry = useCallback(() => {
    setDeck({ state: "starting" })
    setAttempt((count) => count + 1)
  }, [])
  return { deck, retry }
}
