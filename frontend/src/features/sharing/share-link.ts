// The view key travels in the URL fragment, which browsers never send to a server.
export function parseReadOnlyKey(hash: string) {
  const keys = new URLSearchParams(hash.replace(/^#/, '')).getAll('key')
  return keys.length === 1 && keys[0] ? keys[0] : undefined
}

/** The workspace section named by a URL fragment, with or without a view key beside it. */
export function hashSection(hash: string) {
  const value = hash.replace(/^#/, '')
  const params = new URLSearchParams(value)
  return params.has('key') ? params.get('section') ?? '' : value
}

/** A section fragment that keeps any view key, so reloading or copying the address still works. */
export function sectionHash(section: string, currentHash: string) {
  const key = parseReadOnlyKey(currentHash)
  return '#' + (key ? new URLSearchParams({ key, section }).toString() : section)
}

export function readOnlyLink(origin: string, tripId: string, key: string) {
  const link = new URL('/trips/' + encodeURIComponent(tripId), origin)
  link.hash = new URLSearchParams({ key }).toString()
  return link.href
}

/** Accept only links from this deployment, and never navigate to the supplied URL directly. */
export function pastedTripPath(input: string, origin: string) {
  const trimmed = input.trim()
  const local = trimmed.startsWith(origin + '/') ? trimmed.slice(origin.length) : trimmed
  const match = /^\/trips\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})#key=([A-Za-z0-9_-]{1,128})(?:&section=[A-Za-z0-9_-]{1,64})?$/i.exec(local)
  return match ? `/trips/${match[1]}#key=${match[2]}` : undefined
}
