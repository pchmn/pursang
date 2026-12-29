import { EmptyMessage, ErrorMessage, StatusMark, WebPage, type ViewProps } from "@ivin/plugin-api/ui"
import { useDeck } from "../hooks/useDeck.ts"
import { pageKeyOf } from "../rules/pageKey.ts"

export function DeckView({ sessionId }: ViewProps) {
  const { deck, retry } = useDeck()
  switch (deck.state) {
    case "ready":
      return <WebPage url={`${deck.url}&page=${encodeURIComponent(sessionId)}`} pageKey={pageKeyOf(sessionId, deck.url)} />
    case "failed":
      return <ErrorMessage message={deck.message} onRetry={retry} />
    default:
      return (
        <EmptyMessage>
          <StatusMark status="working" label="Starting Pursang" showLabel />
        </EmptyMessage>
      )
  }
}
