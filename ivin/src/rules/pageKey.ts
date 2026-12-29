// ivin shows a kept page as it was, whatever address it is given: a server's new address needs a new key.
export const pageKeyOf = (sessionId: string, url: string | null) =>
  `pursang:${sessionId}:${url === null ? "" : new URL(url).host}`
