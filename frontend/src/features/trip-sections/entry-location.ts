import type { EntryKind } from '@/shared/lib/contracts'

export function persistLocationPin(kind: EntryKind, fieldKey: string) {
  return kind === 'lodging' && fieldKey === 'location'
}

export function applyEntryPin(
  values: Record<string, string>,
  kind: EntryKind,
  pin: { lat?: string; lng?: string },
) {
  const next = { ...values }
  delete next.lat
  delete next.lng
  const lat = String(pin.lat ?? '').trim()
  const lng = String(pin.lng ?? '').trim()
  if (kind !== 'lodging' || !lat || !lng) return next
  const latitude = Number(lat)
  const longitude = Number(lng)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return next
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return next
  next.lat = String(latitude)
  next.lng = String(longitude)
  return next
}
