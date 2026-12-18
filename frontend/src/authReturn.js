import { parseTripRoute, tripRoute } from './model.js'

const returnKey = 'tripplan:auth-return'
const maxAgeMs = 30 * 60 * 1000

// Only a matching, per-request callback marker can consume this short-lived
// same-origin route. Other tabs receive Supabase auth events too.
export function rememberAuthReturn(storage, location, marker, now = Date.now()) {
  try {
    const route = parseTripRoute(location.href, location.origin)
    if (route && typeof marker === 'string' && /^[a-f\d-]{36}$/i.test(marker)) {
      storage.setItem(returnKey, JSON.stringify({ route: tripRoute(route.id, route.key), marker, at: now }))
      return marker
    }
    storage.removeItem(returnKey)
  } catch { /* Storage is optional; sign-in must still work. */ }
  return null
}

export function clearAuthReturn(storage) {
  try { storage.removeItem(returnKey) } catch { /* Storage may be unavailable. */ }
}

export function restoreAuthReturn(storage, location, marker, now = Date.now()) {
  try {
    const raw = storage.getItem(returnKey)
    if (!raw) return false
    let value
    try { value = JSON.parse(raw) } catch { storage.removeItem(returnKey); return false }
    if (!Number.isFinite(value.at) || now < value.at || now - value.at > maxAgeMs || typeof value.route !== 'string' || typeof value.marker !== 'string') {
      storage.removeItem(returnKey)
      return false
    }
    const route = parseTripRoute(value.route, location.origin)
    if (!route) { storage.removeItem(returnKey); return false }
    if (!marker || marker !== value.marker || parseTripRoute(location.href, location.origin)) return false
    storage.removeItem(returnKey)
    location.hash = tripRoute(route.id, route.key)
    return true
  } catch { return false }
}
