import { useCallMethod, useKeepWebPage, type ViewLive, type ViewProps } from "@ivin/plugin-api/ui"
import { useEffect } from "react"
import { pageKeyOf } from "../rules/pageKey.ts"

const LIVE: ViewLive = {}

let openViews = 0

// ivin mounts it for every open view, on screen or not: the server stops once the last one closes.
export const useHoldDeck = ({ sessionId }: Pick<ViewProps, "sessionId">): ViewLive => {
  useKeepWebPage(pageKeyOf(sessionId))
  const call = useCallMethod()
  useEffect(() => {
    openViews += 1
    return () => {
      openViews -= 1
      if (openViews === 0) void call("pursang.release", {})
    }
  }, [call])
  return LIVE
}
