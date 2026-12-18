import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateSettlement, validateSettlementTransition } from './settlement.js'
import { removeSection } from './model.js'
import { replaceTripData } from './excelImport.js'

const people = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]

test('allocates each expense to its participants and subtracts shares from deposits', () => {
  const trip = { people, expenses: [{ id: 'x', amount: 6 }, { id: 'y', amount: 6 }], fund: { initial: 12, contributions: [] },
    settlement: { version: 1, people, expenses: { y: { mode: 'selected', participantIds: ['a', 'b'] } }, deposits: [
      { id: '1', personId: 'a', amount: 7, kind: 'initial' }, { id: '2', personId: 'b', amount: 3, kind: 'initial' }, { id: '3', personId: 'c', amount: 2, kind: 'initial' },
    ] } }
  const result = calculateSettlement(trip)
  assert.deepEqual(result.rows.map(({ id, spent, contributed, balance }) => [id, spent, contributed, balance]), [
    ['a', 5n, 7n, 2n], ['b', 5n, 3n, -2n], ['c', 2n, 2n, 0n],
  ])
  assert.deepEqual(result.issues, [])
})

test('distributes whole-dong remainders by stable id and preserves removed people', () => {
  const result = calculateSettlement({ people: people.slice(0, 2), expenses: [{ id: 'x', amount: 5 }],
    settlement: { version: 1, people, expenses: { x: { mode: 'selected', participantIds: ['c', 'b', 'a'] } }, deposits: [] } })
  assert.deepEqual(result.rows.map(row => [row.id, row.spent]), [['a', 2n], ['b', 2n], ['c', 1n]])
})

test('blocks complete results for missing participants and unattributed fund money', () => {
  const result = calculateSettlement({ people: [], expenses: [{ id: 'x', amount: 10 }], fund: { initial: 10, contributions: [] } })
  assert.ok(result.issues.includes('participants'))
  assert.ok(result.issues.includes('unattributed'))
})

test('does not consider a fund addition attributed by an unrelated deposit', () => {
  const result = calculateSettlement({ people, expenses: [], fund: { initial: 0, contributions: [{ id: 'actual', amount: 5 }] },
    settlement: { version: 1, people, expenses: {}, deposits: [{ id: 'other', personId: 'a', amount: 5, kind: 'additional' }] } })
  assert.ok(result.issues.includes('unattributed'))
})

test('protects settlement history against destructive section removal and Excel replacement', () => {
  const trip = { settlement: { version: 1 }, columns: {}, sectionOrder: ['itinerary', 'people', 'expenses'], customSections: [] }
  assert.throws(() => removeSection(trip, 'people'), /dữ liệu quyết toán/)
  assert.throws(() => removeSection(trip, 'expenses'), /dữ liệu quyết toán/)
  assert.throws(() => replaceTripData(trip, { people: [] }), /Thành viên/)
  assert.throws(() => replaceTripData(trip, { expenses: [] }), /Chi phí/)
})

test('all-member bills follow the current membership, while selected history survives', () => {
  const result = calculateSettlement({ people: people.slice(0, 2), expenses: [{ id: 'x', amount: 6 }, { id: 'y', amount: 3 }],
    settlement: { version: 1, people, expenses: { y: { mode: 'selected', participantIds: ['c'] } }, deposits: [] } })
  assert.deepEqual(result.rows.map(row => [row.id, row.spent]), [['a', 3n], ['b', 3n], ['c', 3n]])
})

test('allows a contribution removal only when its corresponding fund money is removed', () => {
  for (const kind of ['initial', 'additional']) {
    const deposit = { id: 'd', personId: 'a', amount: 10, kind, date: '' }
    const fund = { initial: kind === 'initial' ? 10 : 0, contributions: kind === 'additional' ? [{ id: 'd', amount: 10 }] : [] }
    const previous = { people, expenses: [], fund, settlement: { version: 1, people, expenses: {}, deposits: [deposit] } }
    const candidate = { ...previous, fund: { initial: 0, contributions: [] }, settlement: { ...previous.settlement, deposits: [] } }
    assert.doesNotThrow(() => validateSettlementTransition(previous, candidate))
    assert.throws(() => validateSettlementTransition(previous, { ...candidate, fund }), /đóng góp|quỹ/)
  }
})

test('rejects legacy-style saves that replace members or erase financial history', () => {
  const settlement = { version: 1, people, expenses: { x: { mode: 'selected', participantIds: ['a'] } }, deposits: [{ id: 'd', personId: 'a', amount: 10, kind: 'initial', date: '' }] }
  const previous = { people, expenses: [{ id: 'x', amount: 10 }], fund: { initial: 10, contributions: [] }, settlement }
  assert.throws(() => validateSettlementTransition(previous, { ...previous, people: [{ id: 'new', name: 'New' }] }), /thành viên/)
  assert.throws(() => validateSettlementTransition(previous, { ...previous, people: [people[1], { id: 'new', name: 'New' }] }), /thành viên/)
  assert.throws(() => validateSettlementTransition(previous, { ...previous, people: [], expenses: [], settlement: { ...settlement, expenses: {} } }), /thành viên/)
  const archived = { ...previous, people: [] }
  assert.throws(() => validateSettlementTransition(archived, { ...archived, expenses: [], settlement: { ...settlement, expenses: {} } }), /thành viên|chi phí/)
  assert.throws(() => validateSettlementTransition(archived, { ...archived, people: [{ id: 'new', name: 'New' }], expenses: [{ id: 'new-bill', amount: 10 }], settlement: { ...settlement, expenses: {} } }), /thành viên/)
  assert.throws(() => validateSettlementTransition(previous, { ...previous, settlement: { ...settlement, expenses: {} } }), /tham gia/)
  assert.throws(() => validateSettlementTransition(previous, { ...previous, settlement: { ...settlement, deposits: [] } }), /đóng góp/)
  assert.throws(() => validateSettlementTransition(previous, { ...previous, fund: null }), /quỹ/)
  const legacyFund = { ...previous, fund: { initial: 10, contributions: [{ id: 'f', amount: 3 }] } }
  assert.throws(() => validateSettlementTransition(legacyFund, { ...legacyFund, fund: { initial: 10, contributions: [] } }), /quỹ/)
  assert.doesNotThrow(() => validateSettlementTransition(previous, { ...previous, people: [] }))
})
