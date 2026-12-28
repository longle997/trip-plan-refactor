import type { Period } from './activity-form'

export const PERIOD_WINDOWS: Record<Exclude<Period, 'unscheduled'>, { start: string; end: string; midpoint: string }> = {
  morning: { start: '06:00', end: '12:00', midpoint: '09:00' },
  afternoon: { start: '12:00', end: '18:00', midpoint: '15:00' },
  evening: { start: '18:00', end: '24:00', midpoint: '21:00' },
}

export type WeatherHour = {
  hour: string
  icon?: string
  summary?: string
  temperatureC?: number
  precipitationProbability?: number | null
}

const pending = new Map<string, Promise<{ hours: WeatherHour[] } | null>>()

export function clearWeatherCache() {
  pending.clear()
}

export function firstLocation(activities: { location?: string }[] | undefined) {
  for (const activity of activities || []) {
    const place = String(activity?.location || '').trim()
    if (place) return place
  }
  return ''
}

const CITY_SPLIT = /\s*(?:[&/|,+]| and | và )\s*/i

export function firstCityName(value: string | undefined) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const token = raw.split(CITY_SPLIT).map(part => part.trim()).find(part => part.length >= 2)
  return token || raw
}

export function tripCity(trip?: { city?: string; title?: string }) {
  return firstCityName(trip?.city) || firstCityName(trip?.title)
}

export function floorHour(time: string | undefined) {
  const value = String(time || '')
  if (!/^\d{1,2}:\d{2}/.test(value)) return ''
  const hour = value.split(':')[0].padStart(2, '0')
  return `${hour}:00`
}

function minutes(clock: string) {
  const [hour, minute] = String(clock).split(':').map(Number)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null
  return hour * 60 + minute
}

export function pickHour(hours: WeatherHour[] | undefined, targetHour: string) {
  if (!hours?.length) return null
  const target = minutes(targetHour)
  if (target == null) return hours[0]
  return hours.reduce((best, hour) => {
    const current = minutes(hour.hour)
    const bestValue = minutes(best.hour)
    if (current == null) return best
    if (bestValue == null) return hour
    return Math.abs(current - target) < Math.abs(bestValue - target) ? hour : best
  })
}

export function hoursInPeriod(hours: WeatherHour[] | undefined, part: Period) {
  if (part === 'unscheduled') return []
  const window = PERIOD_WINDOWS[part]
  if (!window) return []
  return (hours || []).filter(hour => hour.hour >= window.start && hour.hour < window.end)
}

export function weatherForPeriod(hours: WeatherHour[] | undefined, part: Period, activityTime?: string) {
  if (part === 'unscheduled') return null
  const slice = hoursInPeriod(hours, part)
  const target = floorHour(activityTime) || PERIOD_WINDOWS[part]?.midpoint
  return pickHour(slice, target)
}

export function weatherForActivity(hours: WeatherHour[] | undefined, time: string | undefined) {
  const target = floorHour(time)
  if (!target) return null
  return pickHour(hours, target)
}

export function weatherSummary(slot: WeatherHour | null | undefined) {
  if (!slot) return ''
  const temp = slot.temperatureC
  const rain = slot.precipitationProbability
  if (temp != null && Number.isFinite(temp) && rain != null && Number.isFinite(rain)) {
    return `${temp}°C · Mưa ${rain}%`
  }
  return slot.summary || ''
}

export async function loadDayWeather(
  getDayWeather: (date: string, location: string, city: string) => Promise<{ hours?: WeatherHour[] } | null>,
  date: string, location: string, city: string,
) {
  const place = String(location || '').trim()
  const fallback = String(city || '').trim()
  if (!date || !place || typeof getDayWeather !== 'function') return null
  const key = `${date}|${place.toLocaleLowerCase('vi-VN')}|${fallback.toLocaleLowerCase('vi-VN')}`
  const existing = pending.get(key)
  if (existing) return existing
  const request = Promise.resolve()
    .then(() => getDayWeather(date, place, fallback))
    .then(body => (Array.isArray(body?.hours) && body.hours.length ? { hours: body.hours } : null))
    .catch(() => null)
  pending.set(key, request)
  const result = await request
  if (!result) pending.delete(key)
  return result
}
