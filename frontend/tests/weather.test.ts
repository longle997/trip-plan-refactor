import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearWeatherCache,
  firstLocation,
  floorHour,
  hoursInPeriod,
  loadDayWeather,
  tripCity,
  weatherForActivity,
  weatherForPeriod,
  weatherSummary,
} from '../src/features/itinerary/weather.ts'

const hours = [
  { hour: '09:00', icon: 'sun', summary: '24°C · Nắng' },
  { hour: '10:00', icon: 'cloud', summary: '26°C · Mưa 20%' },
  { hour: '14:00', icon: 'sun', summary: '29°C · Nắng' },
  { hour: '19:00', icon: 'cloud', summary: '22°C · Mây' },
]

test('firstLocation uses the first non-empty địa điểm', () => {
  assert.equal(firstLocation([{ location: '  ' }, { location: 'Shibuya' }, { location: 'Harajuku' }]), 'Shibuya')
  assert.equal(firstLocation([{ location: '' }]), '')
})

test('period weather aligns to the shift hour range', () => {
  assert.equal(weatherForPeriod(hours, 'morning', '10:30')?.hour, '10:00')
  assert.equal(weatherForPeriod(hours, 'afternoon')?.hour, '14:00')
  assert.equal(weatherForPeriod(hours, 'evening', '19:00')?.hour, '19:00')
  assert.equal(hoursInPeriod(hours, 'morning').length, 2)
  assert.equal(weatherForPeriod(hours, 'morning', '10:30')?.summary, '26°C · Mưa 20%')
})

test('hourly weather matches start time and hides when untimed', () => {
  assert.equal(floorHour('10:30'), '10:00')
  assert.equal(weatherForActivity(hours, '14:00')?.hour, '14:00')
  assert.equal(weatherForActivity(hours, ''), null)
  assert.equal(weatherSummary(null), '')
  assert.equal(
    weatherSummary({ hour: '10:00', icon: 'cloud', temperatureC: 20, precipitationProbability: 12, summary: '20°C · Nhiều mây' }),
    '20°C · Mưa 12%',
  )
})

test('tripCity uses the first city, not a combined trip title', () => {
  assert.equal(tripCity({ title: '  Đà Lạt  ' }), 'Đà Lạt')
  assert.equal(tripCity({ title: 'Tokyo & Kyoto' }), 'Tokyo')
  assert.equal(tripCity({ city: 'Kyoto', title: 'Tokyo & Kyoto' }), 'Kyoto')
  assert.equal(tripCity({ title: '' }), '')
  assert.equal(tripCity({}), '')
})

test('loadDayWeather fails closed and caches successful lookups', async () => {
  clearWeatherCache()
  const calls: [string, string, string][] = []
  const ok = await loadDayWeather(async (date, location, city) => {
    calls.push([date, location, city])
    return { hours }
  }, '2026-07-18', 'Shibuya', 'Tokyo & Kyoto')
  assert.equal(ok?.hours[0].hour, '09:00')
  const cached = await loadDayWeather(async () => { throw new Error('should use cache') }, '2026-07-18', 'Shibuya', 'Tokyo & Kyoto')
  assert.equal(cached, ok)
  assert.deepEqual(calls, [['2026-07-18', 'Shibuya', 'Tokyo & Kyoto']])
  assert.equal(await loadDayWeather(async () => { throw new Error('network') }, '2026-07-19', 'Kyoto', ''), null)
  assert.equal(await loadDayWeather(async () => ({ hours: [] }), '2026-07-20', 'Osaka', 'Osaka'), null)
  assert.equal(await loadDayWeather(async () => ({ hours }), '', 'Shibuya', 'Tokyo'), null)
})
