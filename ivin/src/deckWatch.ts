import type { useCallMethod } from "@ivin/plugin-api/ui"
import type { DeckState } from "./rules/deckState.ts"

type Call = ReturnType<typeof useCallMethod>

const STARTING_POLL_MS = 150
const READY_POLL_MS = 3000

/** Follows the server for every open view of the window, and starts it again when it stops. */
export const makeDeckWatch = () => {
  let deck: DeckState = { state: "starting" }
  let openViews = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  // Changes at each start, so an answer to an earlier one is dropped.
  let run = 0
  const listeners = new Set<() => void>()

  const set = (next: DeckState) => {
    if (JSON.stringify(next) === JSON.stringify(deck)) return
    deck = next
    for (const listener of listeners) listener()
  }

  const poll = async (call: Call, thisRun: number) => {
    const answer = await call("pursang.open", {})
    if (run !== thisRun) return
    const again = (ms: number) => {
      timer = setTimeout(() => void poll(call, thisRun), ms)
    }
    if (!("value" in answer)) {
      // The method is missing while the plugin reloads: the page may still work.
      if (deck.state !== "ready") set({ state: "failed", message: answer.failure })
      return again(READY_POLL_MS)
    }
    const next = answer.value
    set(next)
    // A server that cannot start waits for the user's retry.
    if (next.state !== "failed") again(next.state === "starting" ? STARTING_POLL_MS : READY_POLL_MS)
  }

  const start = (call: Call) => {
    clearTimeout(timer)
    run += 1
    void poll(call, run)
  }

  return {
    read: () => deck,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    retry: (call: Call) => {
      set({ state: "starting" })
      start(call)
    },
    hold: (call: Call) => {
      openViews += 1
      start(call)
      return () => {
        openViews -= 1
        if (openViews > 0) return
        clearTimeout(timer)
        run += 1
        deck = { state: "starting" }
        void call("pursang.release", {})
      }
    },
  }
}

export const deckWatch = makeDeckWatch()
