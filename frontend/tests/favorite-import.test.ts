import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkInMapQuery,
  favouriteActivityLocation,
  favouriteCountedActionLayout,
  foodMapQuery,
  placeSelectionKey,
  rowMapQuery,
} from '../src/features/itinerary/favorite-import.ts'

test('favourite import helpers', () => {
  assert.equal(placeSelectionKey('check-in', 'abc'), 'check-in:abc')
  assert.equal(favouriteActivityLocation({ values: { name: 'Vườn Nhật', location: 'Kyoto' } }, true), 'Vườn Nhật, Kyoto')
  assert.equal(favouriteActivityLocation({ place: 'Vườn Nhật', location: 'Kyoto' }, true), 'Vườn Nhật, Kyoto')
  assert.equal(favouriteActivityLocation({ values: { name: 'Tư Béo', location: '' } }, false), 'Tư Béo')
  assert.equal(favouriteCountedActionLayout(1), 'single')
  assert.equal(favouriteCountedActionLayout(2), 'pair')
  assert.equal(favouriteCountedActionLayout(3), 'overflow')
})

test('map queries prefer location then name', () => {
  assert.equal(checkInMapQuery(' Langbiang '), 'Langbiang')
  assert.equal(foodMapQuery({ values: { location: '321 Hai Bà Trưng', name: 'Tư Béo' } }), '321 Hai Bà Trưng')
  assert.equal(foodMapQuery({ values: { location: '  ', name: 'Tư Béo' } }), 'Tư Béo')
  assert.equal(rowMapQuery({ values: { name: 'Langbiang', location: 'Đà Lạt' } }, true), 'Đà Lạt')
  assert.equal(rowMapQuery({ values: { name: 'Langbiang' } }, true), 'Langbiang')
})
