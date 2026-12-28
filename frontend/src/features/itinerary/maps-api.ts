import { journeyMode, type JourneyModeId } from './journey'
import type { PlacePin } from './pins'

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch('/api' + path, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    })
    if (!response.ok) return null
    return await response.json() as T
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') throw error
    return null
  }
}

export async function getDayWeather(date: string, location: string, city: string) {
  const place = String(location || '').trim()
  if (!date || !place) return null
  const query = `date=${encodeURIComponent(date)}&location=${encodeURIComponent(place)}`
  const fallback = String(city || '').trim()
  const suffix = fallback ? `&city=${encodeURIComponent(fallback)}` : ''
  return getJson<{ hours?: { hour: string; icon?: string; summary?: string }[] }>(`/weather?${query}${suffix}`)
}

export type PlaceSuggestion = {
  name: string
  address?: string
  lat?: number
  lng?: number
  map?: string
  ref?: string
  provider?: string
}

export async function searchPlaces(query: string, city: string, options: { signal?: AbortSignal; provider?: string } = {}) {
  const q = String(query || '').trim()
  if (q.length < 4) return { suggestions: [] as PlaceSuggestion[], unavailable: false, provider: '' }
  const extra = [
    city.trim() ? `city=${encodeURIComponent(city.trim())}` : '',
    options.provider ? `provider=${encodeURIComponent(options.provider)}` : '',
  ].filter(Boolean)
  try {
    const body = await getJson<{ suggestions?: PlaceSuggestion[]; unavailable?: boolean; provider?: string }>(
      `/places?q=${encodeURIComponent(q)}${extra.length ? `&${extra.join('&')}` : ''}`,
      options.signal,
    )
    return {
      suggestions: Array.isArray(body?.suggestions) ? body.suggestions.slice(0, 5) : [],
      unavailable: Boolean(body?.unavailable),
      provider: String(body?.provider || ''),
    }
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') throw error
    return { suggestions: [] as PlaceSuggestion[], unavailable: true, provider: '' }
  }
}

export async function resolvePlace(ref: string, options: { signal?: AbortSignal } = {}) {
  const refid = String(ref || '').trim()
  if (!refid) return null
  try {
    const body = await getJson<PlaceSuggestion>(
      `/places/details?refid=${encodeURIComponent(refid)}`,
      options.signal,
    )
    if (body?.lat == null || body?.lng == null) return null
    return body
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') throw error
    return null
  }
}

export async function getDayJourney(pins: PlacePin[], profile?: string) {
  const points = (pins || []).filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (points.length < 2) return null
  const mode = journeyMode(profile)
  const query = [
    ...points.map(pin => `pin=${encodeURIComponent(`${pin.lat},${pin.lng}`)}`),
    `profile=${encodeURIComponent(mode)}`,
  ].join('&')
  return getJson<{ km?: number | null }>(`/journey?${query}`)
}

export type { JourneyModeId }
