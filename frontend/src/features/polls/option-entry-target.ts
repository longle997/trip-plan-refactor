import type { PollCategory } from '@/shared/lib/contracts'

export type OptionEntryTarget =
  | { section: 'itinerary' }
  | { section: 'lodging'; kind: 'lodging' }
  | { section: 'transport'; kind: 'ride' | 'rental' }

export const optionEntryTarget: Record<PollCategory, OptionEntryTarget> = {
  activity: { section: 'itinerary' },
  hotel: { section: 'lodging', kind: 'lodging' },
  transit: { section: 'transport', kind: 'ride' },
  rentalVehicles: { section: 'transport', kind: 'rental' },
}
