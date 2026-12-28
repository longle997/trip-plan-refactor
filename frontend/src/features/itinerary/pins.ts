export type PlacePin = { lat: number; lng: number; name: string; map: string }

const COORD_PAIR = /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/
const PLUS_CODE = /\b([A-Z0-9]{4,}\+[A-Z0-9]{2,})\b/i
const googleSites = new Set(['google.com', 'www.google.com', 'google.com.vn', 'www.google.com.vn'])

export function pinMapUrl(lat: number | string, lng: number | string, name = '') {
  const query = String(name || '').trim()
  if (query) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

export function asPin(lat: unknown, lng: unknown, name = ''): PlacePin | null {
  if (lat === '' || lng === '' || lat == null || lng == null) return null
  const latitude = Number(lat)
  const longitude = Number(lng)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null
  const label = String(name || '').trim()
  return { lat: latitude, lng: longitude, name: label, map: pinMapUrl(latitude, longitude, label) }
}

export function plusCodeIn(value: string) {
  const match = PLUS_CODE.exec(String(value || ''))
  return match ? match[1].toUpperCase() : ''
}

export function parseMapsPin(value: string): PlacePin | null {
  const text = String(value || '').trim()
  if (!text) return null
  const direct = COORD_PAIR.exec(text)
  if (direct) return asPin(direct[1], direct[2], text)
  try {
    const url = new URL(text)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url.href)
    if (at) return asPin(at[1], at[2])
    for (const key of ['q', 'query', 'origin', 'destination']) {
      const raw = url.searchParams.get(key)
      if (!raw) continue
      let decoded = raw
      try { decoded = decodeURIComponent(raw.replace(/\+/g, ' ')) } catch { /* keep raw */ }
      const pair = COORD_PAIR.exec(decoded.trim())
      if (pair) return asPin(pair[1], pair[2])
    }
    if (googleSites.has(url.hostname)) return null
  } catch {
    return null
  }
  return null
}

export function confirmedPin(row?: { location?: string; lat?: number | null; lng?: number | null; mapUrl?: string; map?: string } | null) {
  if (!row) return null
  const name = String(row.location || '').trim()
  if (!name) return null
  const fromCoords = asPin(row.lat, row.lng, name)
  if (fromCoords) {
    const stored = row.mapUrl || row.map || ''
    return { ...fromCoords, map: stored || fromCoords.map }
  }
  const parsed = parseMapsPin(row.mapUrl || row.map || '')
  return parsed ? { ...parsed, name, map: parsed.map } : null
}

export function hotelPin(hotels?: { location?: string; name?: string; lat?: number | string | null; lng?: number | string | null; map?: string; values?: Record<string, string> }[]) {
  for (const hotel of hotels || []) {
    const name = String(hotel?.location || hotel?.values?.location || hotel?.name || hotel?.values?.name || '').trim()
    const lat = hotel?.lat ?? hotel?.values?.lat
    const lng = hotel?.lng ?? hotel?.values?.lng
    const fromCoords = asPin(lat, lng, name)
    if (fromCoords) return fromCoords
    const parsed = parseMapsPin(hotel?.map || hotel?.values?.map || '')
    if (parsed) return { ...parsed, name: name || parsed.name }
  }
  return null
}

export function dayPinState(
  day: { activities?: Parameters<typeof confirmedPin>[0][] },
  hotels?: Parameters<typeof hotelPin>[0],
  resolvedHotel?: PlacePin | null,
) {
  const hotel = resolvedHotel !== undefined ? resolvedHotel : hotelPin(hotels)
  const activities = (day?.activities || []).map(confirmedPin).filter((pin): pin is PlacePin => Boolean(pin))
  return {
    pins: hotel ? [hotel, ...activities, hotel] : activities,
    hotelPinned: Boolean(hotel),
  }
}

export function directionsUrl(origin: PlacePin, destination: PlacePin, waypoints: PlacePin[] = []) {
  if (!origin || !destination) return ''
  const point = (pin: PlacePin) => `${pin.lat},${pin.lng}`
  const parts = ['api=1', `origin=${point(origin)}`, `destination=${point(destination)}`, 'travelmode=driving']
  const stops = (waypoints || []).filter(Boolean).slice(0, 9)
  if (stops.length) parts.push(`waypoints=${stops.map(point).join('|')}`)
  return `https://www.google.com/maps/dir/?${parts.join('&')}`
}

export type RouteChip = { key: string; label: string; href: string; stops: PlacePin[] }

export function placeShortName(pin?: { name?: string } | null) {
  const raw = String(pin?.name ?? '').trim()
  if (!raw) return ''
  return raw.split(',')[0].replace(/\s+/g, ' ').trim() || raw
}

export function dayRouteChips(pins: PlacePin[], { hotelPinned = false }: { hotelPinned?: boolean; dayNumber?: number } = {}): RouteChip[] {
  const list = Array.isArray(pins) ? pins.filter(Boolean) : []
  const n = list.length
  if (n < 2) return []
  if (n <= 9) {
    return [{
      key: 'route',
      label: 'Xem lộ trình',
      href: directionsUrl(list[0], list[n - 1], list.slice(1, -1)),
      stops: list,
    }]
  }
  const interior = hotelPinned ? list.slice(1, -1) : list
  const maxFirst = hotelPinned ? 10 : 11
  let mid = Math.ceil(interior.length / 2)
  if (mid > maxFirst) mid = maxFirst
  if (mid < 1) mid = 1
  const firstHalf = interior.slice(0, mid)
  const secondHalf = interior.slice(mid)
  const handoff = firstHalf.at(-1)!
  const outOrigin = hotelPinned ? list[0] : firstHalf[0]
  const outWaypoints = hotelPinned ? firstHalf.slice(0, -1) : firstHalf.slice(1, -1)
  const backDest = hotelPinned ? list[n - 1] : (secondHalf.at(-1) || handoff)
  const backWaypoints = hotelPinned ? secondHalf : secondHalf.slice(0, -1)
  const outboundStops = hotelPinned ? [list[0], ...firstHalf] : firstHalf
  const returnStops = hotelPinned ? [handoff, ...secondHalf, list[n - 1]] : [handoff, ...secondHalf]
  return [
    { key: 'out', label: 'Lộ trình đi', href: directionsUrl(outOrigin, handoff, outWaypoints), stops: outboundStops },
    { key: 'back', label: 'Lộ trình về', href: directionsUrl(handoff, backDest, backWaypoints), stops: returnStops },
  ]
}
