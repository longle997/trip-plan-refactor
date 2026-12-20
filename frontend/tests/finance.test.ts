import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatVnd, parseVnd, groupByFinanceDate } from '../src/features/finance/presentation.ts'

test('whole VND accepts plain and locale-grouped digits, never fractions or exponent notation', () => {
  for (const input of ['0001000', '1.000', '1,000', '1 000', '1 000']) assert.equal(parseVnd(input), '1000')
  for (const input of ['', '1.5', '1,00', '1e3', '-1000', '1,000.000', '1. 000']) assert.equal(parseVnd(input), null)
  assert.equal(parseVnd('0'), '0')
  assert.equal(parseVnd('9.007.199.254.740.993'), '9007199254740993')
})

test('formatting never rounds large whole VND and preserves signed balances', () => {
  assert.equal(formatVnd('-9007199254740993', 'vi-VN'), '-9.007.199.254.740.993 ₫')
  assert.equal(formatVnd('9007199254740993', 'en-US'), '9,007,199,254,740,993 ₫')
})

test('groups latest dates first, then undated, keeping rows inside a date stable', () => {
  const rows = [{ date: null, id: 'none' }, { date: '2026-07-20', id: 'a' }, { date: '2026-07-19', id: 'b' }, { date: '2026-07-20', id: 'c' }]
  assert.deepEqual(groupByFinanceDate(rows).map(([d, entries]) => [d, entries.map(x => x.id)]), [['2026-07-20', ['a', 'c']], ['2026-07-19', ['b']], [null, ['none']]])
})
