export function parseReadOnlyKey(search: string) {
  const keys = new URLSearchParams(search).getAll('key')
  return keys.length === 1 && keys[0] ? keys[0] : undefined
}

export function readOnlyLink(origin: string, tripId: string, key: string) {
  const link = new URL('/trips/' + encodeURIComponent(tripId), origin)
  link.searchParams.set('key', key)
  return link.href
}

/** Accept only links from this deployment, and never navigate to the supplied URL directly. */
export function pastedTripPath(input: string, origin: string) {
  const trimmed = input.trim()
  const local = trimmed.startsWith(origin + '/') ? trimmed.slice(origin.length) : trimmed
  const match = /^\/trips\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\?key=([A-Za-z0-9_-]{1,128})$/i.exec(local)
  return match ? `/trips/${match[1]}?key=${match[2]}` : undefined
}
