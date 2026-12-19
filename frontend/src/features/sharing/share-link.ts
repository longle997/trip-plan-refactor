export function parseReadOnlyKey(search: string) {
  const keys = new URLSearchParams(search).getAll('key')
  return keys.length === 1 && keys[0] ? keys[0] : undefined
}

export function readOnlyLink(origin: string, tripId: string, key: string) {
  const link = new URL('/trips/' + encodeURIComponent(tripId), origin)
  link.searchParams.set('key', key)
  return link.href
}
