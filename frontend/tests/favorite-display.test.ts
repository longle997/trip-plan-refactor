import assert from 'node:assert/strict'
import { test } from 'node:test'
import { displayOrEmpty, foodHoursText, nextEatenStatus } from '../src/features/trip-sections/favorite-display.ts'

test('food cards flip eaten and keep empty price/hours placeholders', () => {
  assert.equal(nextEatenStatus('no'), 'yes')
  assert.equal(nextEatenStatus('yes'), 'no')
  assert.equal(nextEatenStatus(''), 'yes')
  assert.equal(displayOrEmpty('', 'Chưa có giá'), 'Chưa có giá')
  assert.equal(displayOrEmpty('45000', 'Chưa có giá'), '45000')
  assert.equal(foodHoursText('10:00', '21:00', value => value), '10:00 – 21:00')
  assert.equal(foodHoursText('10:00', '', value => value), '')
})
