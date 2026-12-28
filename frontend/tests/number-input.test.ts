import test from 'node:test'
import assert from 'node:assert/strict'
import { formatNumberInput, groupingCaret, parseNumberInput } from '../src/shared/lib/number-input.ts'

test('amount inputs group thousands with commas as 1,000,000', () => {
  assert.equal(formatNumberInput('1000000'), '1,000,000')
  assert.equal(formatNumberInput('100000000'), '100,000,000')
  assert.equal(formatNumberInput('1,000'), '1,000')
  assert.equal(formatNumberInput(''), '')
  assert.equal(formatNumberInput('1000.5'), '1000.5')
  assert.equal(parseNumberInput('1,000,000'), 1000000)
  assert.equal(parseNumberInput('1000000'), 1000000)
  assert.ok(Number.isNaN(parseNumberInput('1.5')))
  assert.ok(Number.isNaN(parseNumberInput('-100')))
  assert.ok(Number.isNaN(parseNumberInput('1,2')))
  assert.equal(groupingCaret('1000000', '1,000,000', 7), 9)
})
