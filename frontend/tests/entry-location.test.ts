import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyEntryPin, persistLocationPin } from '../src/features/trip-sections/entry-location.ts'

test('only lodging location fields persist a map pin', () => {
  assert.equal(persistLocationPin('lodging', 'location'), true)
  assert.equal(persistLocationPin('lodging', 'name'), false)
  assert.equal(persistLocationPin('food', 'location'), false)
  assert.equal(persistLocationPin('check-in', 'location'), false)
  assert.equal(persistLocationPin('ride', 'pickup'), false)
  assert.equal(persistLocationPin('rental', 'location'), false)
})

test('lodging save keeps finite coordinates and drops a label-only pin', () => {
  assert.deepEqual(
    applyEntryPin({ name: 'Nhà Mây', location: 'Đà Lạt' }, 'lodging', { lat: '11.94', lng: '108.44' }),
    { name: 'Nhà Mây', location: 'Đà Lạt', lat: '11.94', lng: '108.44' },
  )
  assert.deepEqual(
    applyEntryPin({ name: 'Nhà Mây', location: 'Đà Lạt', lat: '1', lng: '2' }, 'food', { lat: '11.94', lng: '108.44' }),
    { name: 'Nhà Mây', location: 'Đà Lạt' },
  )
  assert.deepEqual(
    applyEntryPin({ name: 'Stay', location: 'Đà Lạt', lat: '11', lng: '108' }, 'lodging', { lat: '', lng: '' }),
    { name: 'Stay', location: 'Đà Lạt' },
  )
})
