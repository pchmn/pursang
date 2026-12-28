// The server prints one JSON line, `{"url", "token"}`, once it listens.
export const pageUrl = (output: string) => {
  const end = output.indexOf("\n")
  if (end === -1) return null
  const { url, token } = JSON.parse(output.slice(0, end)) as { url: string; token: string }
  return `${url}/#token=${token}`
}
