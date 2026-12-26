import test from 'node:test'
import assert from 'node:assert/strict'
import type { Expense } from '../src/shared/lib/contracts.ts'
import {
  activityOptions,
  activitySpendIntent,
  activitySpendTotal,
  expensesForActivity,
  parseOptionalAmount,
} from '../src/features/itinerary/activity-spend.ts'

const members = [{ id: 'p1', name: 'Lena Park' }, { id: 'p2', name: 'Mina Sato' }]
const expenses: Expense[] = [{
  id: 'e1', title: 'Taxi', amount: '25000', payerId: 'p2', payerName: 'Mina Sato',
  date: '2026-07-18', time: '', splitMode: 'all', participantIds: [], notes: '', activityId: null,
}]
const days = [{ id: 'd1', date: '2026-07-18', activities: [{ id: 'a1', title: 'Đến nơi và nhận phòng', time: '10:30', location: '', notes: '' }] }]

test('optional amount is empty, a positive integer, or rejected', () => {
  assert.equal(parseOptionalAmount(''), null)
  assert.equal(parseOptionalAmount('  '), null)
  assert.equal(parseOptionalAmount('150000'), 150000)
  assert.equal(parseOptionalAmount('150,000'), 150000)
  assert.throws(() => parseOptionalAmount('0'))
  assert.throws(() => parseOptionalAmount('abc'))
})

test('activity spend helpers find linked rows and total once', () => {
  const rows = [
    { ...expenses[0], id: 'e1', amount: '150000', activityId: 'a1' },
    { ...expenses[0], id: 'e2', amount: '25000', activityId: null },
    { ...expenses[0], id: 'e3', amount: '10000', activityId: 'a1' },
  ]
  assert.deepEqual(expensesForActivity(rows, 'a1').map(item => item.id), ['e1', 'e3'])
  assert.equal(activitySpendTotal(rows, 'a1'), 160000)
  assert.equal(activitySpendTotal(rows, 'missing'), 0)
  assert.deepEqual(activityOptions(days), [{ id: 'a1', dayId: 'd1', date: '2026-07-18', label: 'Ngày 1 · Đến nơi và nhận phòng' }])
})

test('adding spend from an activity writes one linked expense draft', () => {
  const intent = activitySpendIntent(expenses, members, {
    activityId: 'a1',
    title: 'Đến nơi và nhận phòng',
    date: '2026-07-18',
    time: '10:30',
    spend: { amountText: '150000', payerId: 'p1', participantMode: 'all', participantIds: [] },
  })
  assert.equal(intent.action, 'save')
  if (intent.action !== 'save') return
  assert.equal(intent.id, undefined)
  assert.equal(intent.draft.amount, '150000')
  assert.equal(intent.draft.payerId, 'p1')
  assert.equal(intent.draft.title, 'Đến nơi và nhận phòng')
  assert.equal(intent.draft.date, '2026-07-18')
  assert.equal(intent.draft.time, '10:30')
  assert.equal(intent.draft.splitMode, 'all')
  assert.equal(intent.draft.activityId, 'a1')
})

test('adding spend without a payer is rejected and empty amount unlinks without deleting money', () => {
  assert.throws(() => activitySpendIntent(expenses, members, {
    activityId: 'a1', title: 'Đến nơi', date: '2026-07-18', time: '10:30',
    spend: { amountText: '150000', payerId: '', participantMode: 'all', participantIds: [] },
  }))
  const created: Expense[] = [...expenses, {
    id: 'e2', title: 'Đến nơi và nhận phòng', amount: '150000', payerId: 'p1', payerName: 'Lena Park',
    date: '2026-07-18', time: '10:30', splitMode: 'all', participantIds: [], notes: '', activityId: 'a1',
  }]
  const cleared = activitySpendIntent(created, members, {
    activityId: 'a1', title: 'Đến nơi và nhận phòng', date: '2026-07-18', time: '10:30',
    spend: { amountText: '', payerId: '', participantMode: 'all', participantIds: [] },
  })
  assert.equal(cleared.action, 'unlink')
  if (cleared.action !== 'unlink') return
  assert.equal(cleared.expense.id, 'e2')
  assert.equal(cleared.expense.amount, '150000')
})

test('activity spend can split among selected members and rejects an empty selection', () => {
  assert.throws(() => activitySpendIntent(expenses, members, {
    activityId: 'a1', title: 'Đến nơi', date: '2026-07-18', time: '10:30',
    spend: { amountText: '150000', payerId: 'p1', participantMode: 'selected', participantIds: [] },
  }))
  const intent = activitySpendIntent(expenses, members, {
    activityId: 'a1', title: 'Đến nơi', date: '2026-07-18', time: '10:30',
    spend: { amountText: '150000', payerId: 'p1', participantMode: 'selected', participantIds: ['p1', 'p2'] },
  })
  assert.equal(intent.action, 'save')
  if (intent.action !== 'save') return
  assert.deepEqual(intent.draft.participantIds, ['p1', 'p2'])
  assert.equal(intent.draft.splitMode, 'selected')
})
