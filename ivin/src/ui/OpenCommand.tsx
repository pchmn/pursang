import { useCommandHandler, useOpenView, useSelectedSessionId, type NotifyOptions } from "@ivin/plugin-api/ui"

export function OpenCommand({ notify }: { readonly notify: (options: NotifyOptions) => void }) {
  const sessionId = useSelectedSessionId()
  const openView = useOpenView()
  useCommandHandler(
    "simdeck.open",
    () => {
      if (sessionId === null) return
      void openView(sessionId, "simdeck/devices", {}).then((failure) => failure && notify({ message: failure.text }))
    },
    sessionId !== null,
  )
  return null
}
