export type AppRoute =
  | { kind: 'home' }
  | { kind: 'trip'; id: string }
  | { kind: 'draft'; id: string }
  | { kind: 'consent' }

function decode(value: string) {
  try { return decodeURIComponent(value) } catch { return null }
}

export function appRoute(path: string): AppRoute {
  const trip = /^\/trips\/([^/]+)\/?$/.exec(path)
  if (trip) {
    const id = decode(trip[1])
    return id ? { kind: 'trip', id } : { kind: 'home' }
  }
  const draft = /^\/ai\/drafts\/([^/]+)\/review\/?$/.exec(path)
  if (draft) {
    const id = decode(draft[1])
    return id ? { kind: 'draft', id } : { kind: 'home' }
  }
  if (path === '/oauth/consent' || path === '/oauth/consent/') return { kind: 'consent' }
  return { kind: 'home' }
}
