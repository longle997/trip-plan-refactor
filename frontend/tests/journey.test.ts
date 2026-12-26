import test from 'node:test'
import assert from 'node:assert/strict'
import {
  JOURNEY_CACHE_TTL_MS,
  clearHotelPinCache,
  clearJourneyCache,
  dayStops,
  formatKm,
  hotelLocation,
  journeyCacheKey,
  journeyMode,
  loadDayJourney,
  peekJourneyKm,
  resolveHotelPin,
} from '../src/features/itinerary/journey.ts'
import { asPin } from '../src/features/itinerary/pins.ts'

if (!globalThis.localStorage) {
  const data = new Map<string, string>()
  const store = {
    get length() { return data.size },
    key(index: number) { return [...data.keys()][index] ?? null },
    getItem(key: string) { return data.has(key) ? data.get(key)! : null },
    setItem(key: string, value: string) { data.set(String(key), String(value)) },
    removeItem(key: string) { data.delete(key) },
    clear() { data.clear() },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
}

test('hotel places skip empty locations', () => {
  assert.equal(hotelLocation([{ location: '' }, { location: '  Asakusa, Tokyo  ' }]), 'Asakusa, Tokyo')
  assert.equal(hotelLocation([]), '')
  assert.equal(hotelLocation([{ values: { location: '43/12 Vạn Hạnh' } }]), '43/12 Vạn Hạnh')
})

test('day stops use confirmed pins only and wrap a pinned hotel', () => {
  const hotel = { location: 'Asakusa, Tokyo', lat: 35.7148, lng: 139.7967 }
  const pins = dayStops({
    activities: [
      { location: 'Shibuya', lat: 35.6619, lng: 139.7041 },
      { location: '' },
      { location: 'Harajuku', lat: 35.6702, lng: 139.7027 },
      { location: 'Shinjuku', lat: 35.6938, lng: 139.7034 },
      { location: 'Label only' },
    ],
  }, [hotel])
  assert.equal(pins.length, 5)
  assert.equal(pins[0].name, 'Asakusa, Tokyo')
  assert.equal(pins[1].name, 'Shibuya')
  assert.equal(pins[2].name, 'Harajuku')
  assert.equal(pins[3].name, 'Shinjuku')
  assert.equal(pins[4].name, 'Asakusa, Tokyo')
  const hotelOnly = dayStops({ activities: [{ location: 'Shibuya' }] }, [hotel])
  assert.equal(hotelOnly.length, 2)
  assert.equal(hotelOnly[0].name, 'Asakusa, Tokyo')
  assert.equal(hotelOnly[1].name, 'Asakusa, Tokyo')
  assert.equal(dayStops({ activities: [{ location: 'Shibuya', lat: 35.66, lng: 139.70 }] }, []).length, 1)
})

test('resolveHotelPin prefers stored lat/lng and geocodes a label-only hotel once', async () => {
  clearHotelPinCache()
  let calls = 0
  const search = async (query: string, city: string, options?: { provider?: string }) => {
    calls += 1
    assert.equal(options?.provider, 'nominatim')
    assert.match(query, /Vạn Hạnh/)
    assert.equal(city, 'Đà Lạt')
    return { suggestions: [{ lat: 11.943, lng: 108.441, name: "Kem's House" }] }
  }
  const pinned = await resolveHotelPin([{ location: "Kem's House", lat: 11.941, lng: 108.438 }], 'Đà Lạt', search)
  assert.equal(pinned?.lat, 11.941)
  assert.equal(pinned?.lng, 108.438)
  assert.equal(calls, 0)
  const labelOnly = [{ name: "Kem's House", location: '43/12 Vạn Hạnh, Lâm Viên - Đà Lạt, Lâm Đồng 670000' }]
  const geocoded = await resolveHotelPin(labelOnly, 'Đà Lạt', search)
  assert.equal(geocoded?.lat, 11.943)
  assert.equal(geocoded?.lng, 108.441)
  assert.equal(geocoded?.name, "Kem's House")
  assert.equal(calls, 1)
  assert.equal((await resolveHotelPin(labelOnly, 'Đà Lạt', search))?.lat, 11.943)
  assert.equal(calls, 1)
  const pins = dayStops({ activities: [{ location: 'Thác Datanla', lat: 11.90, lng: 108.45 }] }, labelOnly, geocoded)
  assert.equal(pins[0].lat, 11.943)
  assert.equal(pins[1].lat, 11.90)
  assert.equal(pins[2].lat, 11.943)
})

test('Vietnamese km labels hide empty and use a comma decimal', () => {
  assert.equal(formatKm(18), '18 km')
  assert.equal(formatKm(12.5), '12,5 km')
  assert.equal(formatKm(12.54), '12,5 km')
  assert.equal(formatKm(0), '')
  assert.equal(formatKm(null), '')
  assert.equal(formatKm(undefined), '')
})

test('journey mode maps unknown vehicles to driving', () => {
  assert.equal(journeyMode('driving'), 'driving')
  assert.equal(journeyMode('bike'), 'bike')
  assert.equal(journeyMode('foot'), 'foot')
  assert.equal(journeyMode('transit'), 'driving')
  assert.equal(journeyMode(''), 'driving')
})

test('loadDayJourney hides missing or unmeasurable totals', async () => {
  clearJourneyCache()
  const a = asPin(35.66, 139.70, 'A')!
  const b = asPin(35.67, 139.70, 'B')!
  const c = asPin(35.68, 139.70, 'C')!
  const d = asPin(35.69, 139.70, 'D')!
  const e = asPin(35.70, 139.70, 'E')!
  const f = asPin(35.71, 139.70, 'F')!
  assert.equal(await loadDayJourney(async () => ({ km: 18.4 }), [a, b]), 18.4)
  assert.equal(await loadDayJourney(async () => ({ km: null }), [c, d]), null)
  assert.equal(await loadDayJourney(async () => { throw new Error('nope') }, [e, f]), null)
  assert.equal(await loadDayJourney(async () => ({ km: 18 }), [a]), null)
  const profiles: string[] = []
  const kmFor = async (_pins: typeof a[], profile: string) => {
    profiles.push(profile)
    return { km: { driving: 28.6, bike: 28.8, foot: 26.8 }[profile] }
  }
  clearJourneyCache()
  const meta = { tripId: 'tokyo', dayId: 'day-1' }
  assert.equal(await loadDayJourney(kmFor, [a, b], 'driving', meta), 28.6)
  assert.equal(await loadDayJourney(kmFor, [a, b], 'bike', meta), 28.8)
  assert.equal(await loadDayJourney(kmFor, [a, b], 'foot', meta), 26.8)
  assert.equal(await loadDayJourney(kmFor, [a, b], 'driving', meta), 28.6)
  assert.deepEqual(profiles, ['driving', 'bike', 'foot'])
  assert.equal(peekJourneyKm([a, b], 'bike', meta), 28.8)
})

test('journey km cache lasts 24h per trip day pin hash and mode', async () => {
  clearJourneyCache()
  const a = asPin(35.66, 139.70, 'A')!
  const b = asPin(35.67, 139.70, 'B')!
  const meta = { tripId: 'tokyo', dayId: 'day-1' }
  let calls = 0
  const get = async (_pins: typeof a[], profile: string) => {
    calls += 1
    return { km: profile === 'bike' ? 30.1 : 28.6 }
  }
  assert.equal(await loadDayJourney(get, [a, b], 'driving', meta), 28.6)
  assert.equal(await loadDayJourney(get, [a, b], 'driving', meta), 28.6)
  assert.equal(await loadDayJourney(get, [a, b], 'bike', meta), 30.1)
  assert.equal(calls, 2)
  assert.equal(peekJourneyKm([a, b], 'driving', meta), 28.6)
  const key = `tripplan:journey:${journeyCacheKey({ ...meta, pins: [a, b], profile: 'driving' })}`
  localStorage.setItem(key, JSON.stringify({ km: 28.6, storedAt: Date.now() - JOURNEY_CACHE_TTL_MS - 10 }))
  clearJourneyCache()
  localStorage.setItem(key, JSON.stringify({ km: 28.6, storedAt: Date.now() - JOURNEY_CACHE_TTL_MS - 10 }))
  assert.equal(peekJourneyKm([a, b], 'driving', meta), null)
  assert.equal(await loadDayJourney(get, [a, b], 'driving', meta), 28.6)
  assert.equal(calls, 3)
})
