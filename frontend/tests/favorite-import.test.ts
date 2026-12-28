import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  favoriteActivityLocation,
  favoriteCountedActionLayout,
  favoriteMapQuery,
  favoritePollOptionName,
  placeSelectionKey,
  pollOptionNamesFromSelection,
} from '../src/features/trip-sections/favorite-import.ts'

test('favorite import helpers match original place and layout rules', () => {
  assert.equal(placeSelectionKey('check-in', 'abc'), 'check-in:abc')
  assert.equal(favoriteActivityLocation({ values: { name: 'Vườn Nhật', location: 'Kyoto' } }), 'Vườn Nhật, Kyoto')
  assert.equal(favoriteActivityLocation({ values: { name: 'Tư Béo', location: '' } }), 'Tư Béo')
  assert.equal(favoriteMapQuery({ values: { name: 'Tư Béo', location: '321 Hai Bà Trưng' } }), '321 Hai Bà Trưng')
  assert.equal(favoriteMapQuery({ values: { name: 'Tư Béo', location: '  ' } }), 'Tư Béo')
  assert.equal(favoritePollOptionName({ values: { name: 'Langbiang', location: 'Đà Lạt' } }), 'Langbiang')
  assert.equal(favoriteCountedActionLayout(1), 'single')
  assert.equal(favoriteCountedActionLayout(2), 'pair')
  assert.equal(favoriteCountedActionLayout(3), 'overflow')
})

test('poll import from favorites keeps named options in selection order', () => {
  const rows = new Map([
    ['check-in:a', { values: { name: 'Langbiang' } }],
    ['food:b', { values: { name: 'Tư Béo' } }],
    ['food:c', { values: { name: '  ' } }],
  ])
  assert.deepEqual(
    pollOptionNamesFromSelection(['check-in:a', 'food:c', 'food:b'], key => rows.get(key)),
    ['Langbiang', 'Tư Béo'],
  )
})
