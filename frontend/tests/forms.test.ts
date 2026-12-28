import assert from 'node:assert/strict'
import test from 'node:test'
import { validateTrip } from '../src/features/trips/trip-form.ts'
import { validateActivity, groupActivities } from '../src/features/itinerary/activity-form.ts'

test('trip form trims titles and accepts a four-day trip across two years', () => {
  assert.deepEqual(validateTrip({ title: '  Đà Lạt  ', startDate: '2026-12-30', endDate: '2027-01-02' }), {
    data: { title: 'Đà Lạt', startDate: '2026-12-30', endDate: '2027-01-02' }
  })
})

test('trip creation preserves a chosen mode and accepts no dates or a start only', () => {
  assert.deepEqual(validateTrip({ title: '  Kyoto  ', startDate: '', endDate: '', itineraryMode: 'chronological' }), {
    data: { title: 'Kyoto', itineraryMode: 'chronological' }
  })
  assert.deepEqual(validateTrip({ title: 'Kyoto', startDate: '2027-02-26', endDate: '', itineraryMode: 'grouped' }), {
    data: { title: 'Kyoto', startDate: '2027-02-26', itineraryMode: 'grouped' }
  })
  assert.deepEqual(validateTrip({ title: 'Kyoto', startDate: '', endDate: '2027-02-26' }), { error: 'dateInvalid' })
})

test('trip form rejects bogus, reversed and overlong date ranges', () => {
  const title = 'Da Lat'
  assert.deepEqual(validateTrip({ title, startDate: '2027-02-30', endDate: '2027-03-02' }), { error: 'dateInvalid' })
  assert.deepEqual(validateTrip({ title, startDate: '2027-03-02', endDate: '2027-03-01' }), { error: 'dateOrder' })
  assert.deepEqual(validateTrip({ title, startDate: '2027-01-01', endDate: '2028-01-02' }), { error: 'dateRange' })
})

test('activity form trims only and leaves optional empty values as strings', () => {
  assert.deepEqual(validateActivity({ title: '  Đi dạo ', time: '', location: ' Hồ Xuân Hương   ', notes: '  ' }), {
    data: { title: 'Đi dạo', time: '', location: 'Hồ Xuân Hương', notes: '', lat: null, lng: null, mapUrl: '' }
  })
  assert.deepEqual(validateActivity({ title: '  ', time: '', location: '', notes: '' }), { error: 'titleRequired' })
  assert.deepEqual(validateActivity({ title: 'Bữa tối', time: '25:20', location: '', notes: '' }), { error: 'timeInvalid' })
})

test('activities are sorted chronologically in morning, afternoon and evening, with untimed plans last', () => {
  const activity = (id: string, time: string) => ({ id, title: id, time, location: '', notes: '' })
  const rows = [activity('five', ''), activity('three', '12:00'), activity('two', '08:00'), activity('four', '18:00'), activity('one', '06:00')]
  assert.deepEqual(groupActivities(rows).map(([part, entries]) => [part, entries.map(entry => entry.id)]), [
    ['morning', ['one', 'two']], ['afternoon', ['three']], ['evening', ['four']], ['unscheduled', ['five']]
  ])
  assert.equal(rows[0].id, 'five')
})

test('an explicit day part overrides the clock and works without a start time', () => {
  const rows = [
    { id: 'dinner', title: 'Dinner', time: '08:30', dayPart: 'evening' as const, location: '', notes: '' },
    { id: 'coffee', title: 'Coffee', time: '', dayPart: 'morning' as const, location: '', notes: '' },
  ]
  assert.deepEqual(groupActivities(rows).map(([part, values]) => [part, values.map(row => row.id)]), [
    ['morning', ['coffee']], ['evening', ['dinner']],
  ])
})
