import { useCallMethod, type ViewLive } from "@ivin/plugin-api/ui"
import { useEffect } from "react"

const LIVE: ViewLive = {}

let openViews = 0

// ivin mounts it for every open view, on screen or not: the server stops once the last one closes.
export const useHoldDeck = (): ViewLive => {
  const call = useCallMethod()
  useEffect(() => {
    openViews += 1
    return () => {
      openViews -= 1
      if (openViews === 0) void call("simdeck.release", {})
    }
  }, [call])
  return LIVE
}
