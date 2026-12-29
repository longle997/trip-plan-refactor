const selectionByTrip = new Map<string, string>()

export function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function tripTimeZone(trip?: { timeZone?: string | null }) {
  const value = String(trip?.timeZone || '').trim()
  return value || null
}

const VIETNAM_PLACES = [
  'việt nam', 'viet nam', 'vietnam', 'hà nội', 'ha noi', 'hanoi',
  'hồ chí minh', 'ho chi minh', 'sài gòn', 'sai gon', 'saigon',
  'đà lạt', 'da lat', 'dalat', 'đà nẵng', 'da nang', 'nha trang',
  'hội an', 'hoi an', 'huế', 'hue', 'phú quốc', 'phu quoc',
  'vũng tàu', 'vung tau', 'cần thơ', 'can tho', 'ninh bình', 'ninh binh',
  'sapa', 'sa pa', 'hạ long', 'ha long',
]

export function vietnamTimeZoneHint(place: string | undefined) {
  const text = String(place || '').normalize('NFC').toLowerCase()
  return text && VIETNAM_PLACES.some(name => text.includes(name)) ? 'Asia/Ho_Chi_Minh' : null
}

export function effectiveTripTimeZone(trip?: { timeZone?: string | null; city?: string; title?: string }) {
  return tripTimeZone(trip) || vietnamTimeZoneHint(trip?.city) || vietnamTimeZoneHint(trip?.title) || deviceTimeZone()
}

export function isoDateInTimeZone(timeZone: string | null | undefined, now = new Date()) {
  if (!timeZone) return localIsoDate(now)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function localIsoDate(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function todayIsoInTripZone(trip?: { timeZone?: string | null }, now = new Date()) {
  return isoDateInTimeZone(effectiveTripTimeZone(trip), now)
}

export function tripDayIncludesToday(days: { date?: string | null }[] | undefined, trip?: { timeZone?: string | null }, now = new Date()) {
  if (!days?.length) return false
  const today = todayIsoInTripZone(trip, now)
  return days.some(day => day.date === today)
}

export function isHomNayDay(dayDate: string | null | undefined, days: { date?: string | null }[], trip?: { timeZone?: string | null }, now = new Date()) {
  if (!dayDate || !tripDayIncludesToday(days, trip, now)) return false
  return dayDate === todayIsoInTripZone(trip, now)
}

export function msUntilNextMidnightInTimeZone(timeZone: string | null | undefined, now = new Date()) {
  const zone = timeZone || deviceTimeZone()
  const today = isoDateInTimeZone(zone, now)
  let hi = now.getTime() + 86_400_000
  if (isoDateInTimeZone(zone, new Date(hi)) === today) hi += 86_400_000
  let lo = now.getTime()
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2
    if (isoDateInTimeZone(zone, new Date(mid)) === today) lo = mid
    else hi = mid
  }
  return Math.max(0, hi - now.getTime() + 50)
}

export function rememberSelectedDay(tripId: string, dayId: string | null) {
  if (tripId) selectionByTrip.set(tripId, dayId ?? 'all')
}

export function forgetSelectedDay(tripId: string) {
  if (tripId) selectionByTrip.delete(tripId)
}

export function resetSelectedDays() {
  selectionByTrip.clear()
}

export function localClock(now = new Date()) {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function isPastActivity(dayDate: string | null | undefined, time: string | undefined, now = new Date()) {
  if (!dayDate) return false
  const today = localIsoDate(now)
  if (dayDate > today) return false
  if (dayDate < today) return true
  if (!time) return false
  return time < localClock(now)
}

export function initialSelectedDayId(days: { id: string; date?: string | null }[], { today = localIsoDate(), tripId }: { today?: string; tripId?: string } = {}) {
  if (!days?.length) return null
  const remembered = tripId ? selectionByTrip.get(tripId) : undefined
  if (remembered === 'all') return null
  if (remembered && days.some(day => day.id === remembered)) return remembered
  return days.find(day => day.date === today)?.id || days[0].id
}
