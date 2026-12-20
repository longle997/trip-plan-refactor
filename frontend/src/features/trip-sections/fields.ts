import type { EntryKind, ItineraryColumn } from '@/shared/lib/contracts'
import type { MessageKey } from '@/shared/lib/messages'

export type Field = {
  key: string; label: MessageKey | { text: string }; type?: 'location' | 'time' | 'date' | 'tel' | 'amount'
  required?: boolean; max?: number; choices?: Array<{ value: string; label: MessageKey | { text: string } }>
}

const location: Field = { key: 'location', label: 'location', type: 'location', max: 160 }
const phone: Field = { key: 'phone', label: 'rosterPhone', type: 'tel', max: 40 }
const name: Field = { key: 'name', label: 'sectionEntryName', required: true }

const forms: Record<EntryKind, Field[]> = {
  lodging: [{ ...name, label: 'hotelName' }, { ...location, required: true }, phone],
  ride: [
    { ...name, required: false },
    { key: 'mode', label: 'rideMode', required: true, choices: [{ value: 'plane', label: 'ridePlane' }, { value: 'car', label: 'rideCar' }] },
    { key: 'start', label: 'rideStart', type: 'time', required: true },
    { key: 'arrival', label: 'rideArrival', type: 'time' },
    { key: 'pickup', label: 'ridePickup', type: 'location', required: true, max: 160 }, phone,
    { key: 'date', label: 'rideDate', type: 'date' }, { key: 'arrivalDate', label: 'rideArrivalDate', type: 'date' },
  ],
  rental: [name, phone, location, { key: 'pickupDate', label: 'rentalPickup', type: 'date' }, { key: 'returnDate', label: 'rentalReturn', type: 'date' }],
  'check-in': [{ ...name, max: 160 }, location, { key: 'fee', label: 'visitFee', type: 'amount' }],
  food: [
    name, location, { key: 'opens', label: 'foodOpens', type: 'time' }, { key: 'closes', label: 'foodCloses', type: 'time' },
    { key: 'price', label: 'foodPrice', type: 'amount' },
    { key: 'eaten', label: 'foodEaten', choices: [{ value: 'yes', label: 'foodYes' }, { value: 'no', label: 'foodNo' }] },
  ],
  custom: [{ ...name, label: 'customEntryName' }],
}

export function entryFields(kind: EntryKind, columns: ItineraryColumn[] = []): Field[] {
  return [...forms[kind], ...columns.map((column): Field => ({
    key: column.id, label: { text: column.label }, max: 160,
    type: column.kind === 'time' || column.kind === 'location' ? column.kind : undefined,
    choices: column.kind === 'select' ? column.options.map(value => ({ value, label: { text: value } })) : undefined,
  }))]
}

export const addLabel: Record<EntryKind, MessageKey> = {
  lodging: 'addLodging', ride: 'addRide', rental: 'addRental', 'check-in': 'addCheckIn', food: 'addFood', custom: 'addCustomEntry',
}
