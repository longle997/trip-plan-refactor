import test from 'node:test'
import assert from 'node:assert/strict'
import { addDate, formatDate, formatMoney, hotelTally, mapUrl, mergePolledTrip, newTrip, parseTripRoute, rebaseTrip, removeSection, restoreSection, roleFor } from './model.js'

test('view links are separate from owner and editor permissions', () => {
  const trip = newTrip({ title: 'Kyoto', userId: 'owner', mode: 'hourly', date: '2026-12-04' })
  trip.members.push('editor')
  assert.equal(roleFor(trip, null, trip.shareKey), 'viewer')
  assert.equal(roleFor(trip, 'stranger', trip.shareKey), 'viewer')
  assert.equal(roleFor(trip, 'editor', ''), 'editor')
  assert.equal(roleFor(trip, 'owner', ''), 'owner')
  assert.equal(roleFor(trip, null, 'revoked'), null)
  assert.equal(trip.days[0].date, '2026-12-04')
  assert.equal(trip.days[0].activities.length, 0)
})

test('hotel tally recognizes positive ties and ignores deleted options', () => {
  const hotels = [{ id: 'a' }, { id: 'b' }]
  assert.deepEqual(hotelTally(hotels, {}), { counts: { a: 0, b: 0 }, highest: 0, tied: false })
  assert.deepEqual(hotelTally(hotels, { one: 'a', two: 'b', three: 'deleted' }), {
    counts: { a: 1, b: 1 }, highest: 1, tied: true,
  })
})

test('links stay on the app origin and Maps links allow only supported HTTPS destinations', () => {
  const origin = 'https://trip.example'
  assert.deepEqual(parseTripRoute('/#/trip/sample-trip?k=good', origin), { id: 'sample-trip', key: 'good' })
  assert.equal(parseTripRoute('https://other.example/#/trip/sample-trip?k=good', origin), null)
  assert.equal(parseTripRoute('#/trip/../../bad', origin), null)
  assert.equal(mapUrl('Place', 'javascript:alert(1)'), '')
  assert.match(mapUrl('Tokyo'), /^https:\/\/maps\.google\.com\//)
})

test('Vietnamese amounts use whole VND and trip days handle month boundaries', () => {
  assert.match(formatMoney(150000), /150\.000\s*₫/)
  assert.equal(addDate('2026-12-31', 1), '2027-01-01')
  assert.equal(addDate('', 1), '')
})

test('unsupported dates do not crash rendering or overflow the date control', () => {
  assert.equal(formatDate('10000-01-01'), '—')
  assert.equal(addDate('9999-12-31', 1), '')
})

test('retry reapplies edited values while keeping a collaborator’s other changes', () => {
  const before = { revision: 1, people: [{ id: 'a', name: 'Lena', phone: '' }] }
  const draft = { ...before, people: [{ id: 'a', name: 'Lena Park', phone: '' }] }
  const latest = { revision: 2, people: [{ id: 'a', name: 'Lena', phone: '123' }, { id: 'b', name: 'Sam' }] }
  assert.deepEqual(rebaseTrip(before, draft, latest), {
    revision: 2, people: [{ id: 'a', name: 'Lena Park', phone: '123' }, { id: 'b', name: 'Sam' }],
  })
  assert.throws(() => rebaseTrip(before, draft, { revision: 2, people: [] }), /đã bị xóa/)
})

test('moving an activity rejects a concurrent edit or move to avoid losing data', () => {
  const before = { days: [
    { id: 'd1', activities: [{ id: 'a', name: 'Old' }] },
    { id: 'd2', activities: [] },
    { id: 'd3', activities: [] },
  ] }
  const draft = { days: [
    { id: 'd1', activities: [] },
    { id: 'd2', activities: [{ id: 'a', name: 'Old' }] },
    { id: 'd3', activities: [] },
  ] }
  const concurrentEdit = { days: [
    { id: 'd1', activities: [{ id: 'a', name: 'New' }] },
    { id: 'd2', activities: [] },
    { id: 'd3', activities: [] },
  ] }
  const concurrentMove = { days: [
    { id: 'd1', activities: [] },
    { id: 'd2', activities: [] },
    { id: 'd3', activities: [{ id: 'a', name: 'Old' }] },
  ] }
  assert.throws(() => rebaseTrip(before, draft, concurrentEdit), /hoạt động/i)
  assert.throws(() => rebaseTrip(before, draft, concurrentMove), /hoạt động/i)
  assert.deepEqual(rebaseTrip(before, draft, before), draft)
})

test('removing and restoring a built-in section resets only its contents', () => {
  const original = { sectionOrder: ['itinerary', 'people', 'hotel'], people: [{ id: 'a' }], hotels: [{ id: 'h' }], votes: { one: 'h' }, columns: { hotel: [{ id: 'c' }], people: [] }, customSections: [] }
  const removed = removeSection(original, 'hotel')
  assert.deepEqual(removed.hotels, [])
  assert.deepEqual(removed.votes, {})
  assert.deepEqual(removed.people, original.people)
  assert.equal(removed.columns.hotel, undefined)
  assert.deepEqual(removed.sectionOrder, ['itinerary', 'people'])
  const restored = restoreSection(removed, 'hotel')
  assert.deepEqual(restored.sectionOrder, ['itinerary', 'people', 'hotel'])
  assert.deepEqual(restored.hotels, [])
  assert.throws(() => removeSection(original, 'itinerary'))
  const favourite = newTrip({ title: 'Đà Lạt', userId: 'owner', mode: 'parts' })
  assert.deepEqual(favourite.sectionOrder, ['itinerary', 'people', 'expenses', 'hotel', 'transit', 'favourite'])
  favourite.checkIns = [{ id: 'c', place: 'Langbiang', fee: '' }]
  favourite.foodPlaces = [{ id: 'f', name: 'Tư Béo', location: '', priceText: '150k', hours: '', eaten: false, photos: [{ id: 'p' }] }]
  const cleared = removeSection(favourite, 'favourite')
  assert.deepEqual(cleared.checkIns, [])
  assert.deepEqual(cleared.foodPlaces, [])
  assert.equal(cleared.sectionOrder.includes('favourite'), false)
  const back = restoreSection(cleared, 'favourite')
  assert.equal(back.sectionOrder.at(-1), 'favourite')
  assert.deepEqual(back.checkIns, [])
  const edited = { ...favourite, foodPlaces: [{ ...favourite.foodPlaces[0], priceText: '200k' }] }
  assert.throws(() => rebaseTrip(favourite, edited, cleared), /bị xóa/i)
  assert.throws(() => rebaseTrip(favourite, cleared, edited), /thay đổi/i)
})

test('concurrent section edits cannot hide or recreate deleted section content', () => {
  const base = { sectionOrder: ['itinerary', 'people'], people: [], customSections: [] }
  const mine = { ...base, sectionOrder: [...base.sectionOrder, 'mine'], customSections: [{ id: 'mine', rows: [] }] }
  const theirs = { ...base, sectionOrder: [...base.sectionOrder, 'theirs'], customSections: [{ id: 'theirs', rows: [] }] }
  assert.throws(() => rebaseTrip(base, mine, theirs), /mục/i)
  const draft = { ...base, people: [{ id: 'p1', name: 'Lena' }] }
  const removed = { ...base, sectionOrder: ['itinerary'] }
  assert.throws(() => rebaseTrip(base, draft, removed), /mục/i)
  const concurrentPerson = { ...base, people: [{ id: 'p2', name: 'Mina' }] }
  assert.throws(() => rebaseTrip(base, removed, concurrentPerson), /mục/i)
  const custom = { sectionOrder: ['itinerary', 'custom'], columns: {}, customSections: [{ id: 'custom', rows: [{ id: 'a' }] }] }
  const deletedCustom = { ...custom, sectionOrder: ['itinerary'], customSections: [] }
  const changedCustom = { ...custom, customSections: [{ id: 'custom', rows: [{ id: 'a' }, { id: 'b' }] }] }
  assert.throws(() => rebaseTrip(custom, deletedCustom, changedCustom), /mục/i)
})

test('a stale draft cannot overwrite a different concurrent edit to the same field', () => {
  const before = { revision: 1, title: 'Before', days: [{ id: 'day', activities: [{ id: 'activity', name: 'Before', note: '' }] }] }
  const draft = { ...before, title: 'Mine', days: [{ id: 'day', activities: [{ id: 'activity', name: 'Mine', note: '' }] }] }
  const changedTitle = { ...before, revision: 2, title: 'Theirs' }
  const changedActivity = { ...before, revision: 2, days: [{ id: 'day', activities: [{ id: 'activity', name: 'Theirs', note: '' }] }] }
  assert.throws(() => rebaseTrip(before, draft, changedTitle), /thay đổi/i)
  assert.throws(() => rebaseTrip(before, draft, changedActivity), /thay đổi/i)
  const sameEdit = { ...before, revision: 2, title: 'Mine' }
  assert.equal(rebaseTrip(before, draft, sameEdit).title, 'Mine')
})

test('deleting a row or property rejects a concurrent edit instead of dropping it', () => {
  const before = { people: [{ id: 'person', name: 'Before' }], note: 'Before' }
  const deletingRow = { ...before, people: [] }
  const updatedRow = { ...before, people: [{ id: 'person', name: 'Theirs' }] }
  assert.throws(() => rebaseTrip(before, deletingRow, updatedRow), /thay đổi/i)
  const deletingNote = { people: before.people }
  assert.throws(() => rebaseTrip(before, deletingNote, { ...before, note: 'Theirs' }), /thay đổi/i)
})


test('an older poll cannot replace a newer rotation even when the share key is omitted', () => {
  const current = { identity: 'trip-a', role: 'owner', trip: { revision: 4, shareKey: 'new-key' } }
  const stale = { role: 'owner', trip: { revision: 3 } }
  assert.equal(mergePolledTrip(current, stale, 'trip-a'), current)
  const newer = { role: 'owner', trip: { revision: 5 } }
  assert.deepEqual(mergePolledTrip(current, newer, 'trip-a'), { ...newer, trip: { ...newer.trip, shareKey: 'new-key' }, identity: 'trip-a' })
  assert.deepEqual(mergePolledTrip(current, stale, 'trip-b'), { ...stale, identity: 'trip-b' })
})

test('owner polling preserves a one-time share key only for the same owner and identity', () => {
  const previous = { identity: 'trip-a', role: 'owner', trip: { revision: 4, shareKey: 'one-time' } }
  const equal = { role: 'owner', trip: { revision: 4, title: 'Same' } }
  const newer = { role: 'owner', trip: { revision: 5, title: 'Updated' } }
  assert.equal(mergePolledTrip(previous, equal, 'trip-a').trip.shareKey, 'one-time')
  assert.equal(mergePolledTrip(previous, newer, 'trip-a').trip.shareKey, 'one-time')
  assert.equal(mergePolledTrip(previous, { role: 'viewer', trip: { revision: 5 } }, 'trip-a').trip.shareKey, undefined)
  const downgraded = mergePolledTrip(previous, { role: 'viewer', trip: { revision: 3 } }, 'trip-a')
  assert.equal(downgraded.role, 'viewer')
  assert.equal(downgraded.trip.shareKey, undefined)
  assert.equal(mergePolledTrip(previous, newer, 'trip-b').trip.shareKey, undefined)
  assert.equal(mergePolledTrip(previous, { role: 'owner', trip: { revision: 5, shareKey: null } }, 'trip-a').trip.shareKey, null)
  assert.equal(mergePolledTrip(previous, { role: 'owner', trip: { revision: 5, shareKey: 'replacement' } }, 'trip-a').trip.shareKey, 'replacement')
})
