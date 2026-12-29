export type RecentTrip = { id: string; title: string }

export const RECENT_TRIPS_LIMIT = 8

export function recentTripsKey(userId: string) {
  return `tripplan:recent:${userId}`
}

export function readRecentTrips(userId: string, storage: Pick<Storage, 'getItem'> = localStorage): RecentTrip[] {
  if (!userId) return []
  try {
    const parsed = JSON.parse(storage.getItem(recentTripsKey(userId)) ?? '')
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap(item => {
      const id = String(item?.id ?? '').trim()
      const title = String(item?.title ?? '').trim()
      return id && title ? [{ id, title }] : []
    }).slice(0, RECENT_TRIPS_LIMIT)
  } catch {
    return []
  }
}

export function rememberRecentTrip(
  userId: string,
  trip: RecentTrip,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): RecentTrip[] {
  if (!userId || !trip.id) return readRecentTrips(userId, storage)
  const trips = [
    { id: trip.id, title: trip.title.trim() || trip.id },
    ...readRecentTrips(userId, storage).filter(item => item.id !== trip.id),
  ].slice(0, RECENT_TRIPS_LIMIT)
  try {
    storage.setItem(recentTripsKey(userId), JSON.stringify(trips))
  } catch {
    /* Recent trips are convenience data. */
  }
  return trips
}

export function otherRecentTrips(trips: RecentTrip[], openTripId: string) {
  return trips.filter(item => item.id !== openTripId).slice(0, RECENT_TRIPS_LIMIT)
}
