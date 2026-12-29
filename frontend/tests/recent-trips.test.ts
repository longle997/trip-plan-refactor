import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  otherRecentTrips,
  readRecentTrips,
  recentTripsKey,
  rememberRecentTrip,
} from '../src/features/workspace/recent-trips.ts'

function memory() {
  const data = new Map<string, string>()
  return {
    getItem(key: string) { return data.get(key) ?? null },
    setItem(key: string, value: string) { data.set(key, value) },
  }
}

test('recent trips keep the latest eight other than the open trip', () => {
  const storage = memory()
  rememberRecentTrip('user-a', { id: 't1', title: 'One' }, storage)
  rememberRecentTrip('user-a', { id: 't2', title: 'Two' }, storage)
  const listed = rememberRecentTrip('user-a', { id: 't1', title: 'One renamed' }, storage)
  assert.equal(recentTripsKey('user-a'), 'tripplan:recent:user-a')
  assert.deepEqual(listed.map(item => item.id), ['t1', 't2'])
  assert.equal(listed[0].title, 'One renamed')
  assert.deepEqual(otherRecentTrips(listed, 't1').map(item => item.id), ['t2'])
  for (let index = 3; index <= 10; index += 1) {
    rememberRecentTrip('user-a', { id: `t${index}`, title: `Trip ${index}` }, storage)
  }
  const capped = readRecentTrips('user-a', storage)
  assert.equal(capped.length, 8)
  assert.equal(capped[0].id, 't10')
  assert.ok(!capped.some(item => item.id === 't2'))
})
