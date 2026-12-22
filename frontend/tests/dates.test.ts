import assert from 'node:assert/strict'
import test from 'node:test'
import { nextTripDate } from '../src/shared/lib/dates.ts'

const days = (...dates: (string | null)[]) => dates.map(date => ({ date }))

test('suggests the day after the last itinerary day, across months and years', () => {
  assert.equal(nextTripDate(days('2027-02-12', '2027-02-13')), '2027-02-14')
  assert.equal(nextTripDate(days('2026-12-31')), '2027-01-01')
  assert.equal(nextTripDate(days('2028-02-28')), '2028-02-29')
})

test('skips dates another day already uses', () => {
  assert.equal(nextTripDate(days('2027-02-12', '2027-02-13', '2027-02-11')), '2027-02-14')
})

test('suggests nothing without a dated last day or past the last supported date', () => {
  assert.equal(nextTripDate([]), '')
  assert.equal(nextTripDate(days(null)), '')
  assert.equal(nextTripDate(days('2027-02-12', null)), '')
  assert.equal(nextTripDate(days('9999-12-31')), '')
})
