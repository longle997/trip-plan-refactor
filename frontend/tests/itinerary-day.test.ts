import test from 'node:test'
import assert from 'node:assert/strict'
import {
  effectiveTripTimeZone,
  forgetSelectedDay,
  initialSelectedDayId,
  isHomNayDay,
  isPastActivity,
  isoDateInTimeZone,
  localIsoDate,
  msUntilNextMidnightInTimeZone,
  rememberSelectedDay,
  resetSelectedDays,
  todayIsoInTripZone,
  tripDayIncludesToday,
  vietnamTimeZoneHint,
} from '../src/features/itinerary/itinerary-day.ts'

const days = [
  { id: 'd1', date: '2026-01-01' },
  { id: 'd2', date: '2026-01-02' },
  { id: 'd3', date: '2026-01-03' },
]

test('iso date in a trip time zone follows that zone calendar', () => {
  const when = new Date('2026-07-17T18:30:00Z')
  assert.equal(isoDateInTimeZone('Asia/Tokyo', when), '2026-07-18')
  assert.equal(isoDateInTimeZone('America/New_York', when), '2026-07-17')
})

test('vietnam destinations infer Ho Chi Minh time when no trip zone is stored', () => {
  assert.equal(vietnamTimeZoneHint('Đà Lạt'), 'Asia/Ho_Chi_Minh')
  assert.equal(vietnamTimeZoneHint('Tokyo'), null)
  assert.equal(effectiveTripTimeZone({ timeZone: 'Asia/Tokyo', title: 'Đà Lạt' }), 'Asia/Tokyo')
  assert.equal(effectiveTripTimeZone({ title: 'Đà Lạt bốn ngày' }), 'Asia/Ho_Chi_Minh')
})

test('hôm nay compares against trip zone and hides off-trip', () => {
  const range = [
    { id: 'd1', date: '2026-07-18' },
    { id: 'd2', date: '2026-07-19' },
  ]
  const trip = { timeZone: 'Asia/Tokyo' }
  const onTrip = new Date('2026-07-18T10:00:00+09:00')
  const offTrip = new Date('2026-12-19T10:00:00+09:00')
  assert.equal(todayIsoInTripZone(trip, onTrip), '2026-07-18')
  assert.equal(tripDayIncludesToday(range, trip, onTrip), true)
  assert.equal(isHomNayDay('2026-07-18', range, trip, onTrip), true)
  assert.equal(isHomNayDay('2026-07-19', range, trip, onTrip), false)
  assert.equal(tripDayIncludesToday(range, trip, offTrip), false)
  assert.equal(isHomNayDay('2026-07-18', range, trip, offTrip), false)
})

test('next midnight in a time zone lands on the following iso day', () => {
  const zone = 'Asia/Tokyo'
  const before = new Date('2026-07-18T23:30:00+09:00')
  const wait = msUntilNextMidnightInTimeZone(zone, before)
  assert.ok(wait > 0 && wait < 31 * 60_000)
  const after = new Date(before.getTime() + wait)
  assert.equal(isoDateInTimeZone(zone, after), '2026-07-19')
})

test('local iso date uses the device calendar day, not UTC', () => {
  assert.equal(localIsoDate(new Date(2026, 0, 2, 0, 30)), '2026-01-02')
  assert.equal(localIsoDate(new Date(2026, 0, 2, 23, 30)), '2026-01-02')
})

test('opening lịch trình selects the day whose date is today', () => {
  resetSelectedDays()
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02' }), 'd2')
})

test('opening lịch trình keeps the first day when today is not on the trip', () => {
  resetSelectedDays()
  assert.equal(initialSelectedDayId(days, { today: '2026-12-19' }), 'd1')
  assert.equal(initialSelectedDayId([], { today: '2026-01-02' }), null)
  assert.equal(initialSelectedDayId([{ id: 'd1', date: '' }], { today: '2026-01-02' }), 'd1')
})

test('past activities are yesterday, or today after start time', () => {
  const now = new Date(2026, 11, 19, 14, 30)
  assert.equal(isPastActivity('2026-12-18', '18:00', now), true)
  assert.equal(isPastActivity('2026-12-18', '', now), true)
  assert.equal(isPastActivity('2026-12-19', '10:30', now), true)
  assert.equal(isPastActivity('2026-12-19', '14:30', now), false)
  assert.equal(isPastActivity('2026-12-19', '18:00', now), false)
  assert.equal(isPastActivity('2026-12-19', '', now), false)
  assert.equal(isPastActivity('2026-12-20', '08:00', now), false)
  assert.equal(isPastActivity('', '08:00', now), false)
})

test('a remembered day choice stays until the trip is left', () => {
  resetSelectedDays()
  rememberSelectedDay('trip-a', null)
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02', tripId: 'trip-a' }), null)
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02', tripId: 'trip-b' }), 'd2')
  forgetSelectedDay('trip-a')
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02', tripId: 'trip-a' }), 'd2')
})
