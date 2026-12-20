import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makePollOptions, pollResults, memberLabels } from '../src/features/polls/poll-model.ts'

test('authoring trims line inputs, drops empty lines, and preserves option IDs across edits', () => {
  let n = 0
  const old = [{ id: 'old-a', name: 'Garden' }, { id: 'old-b', name: 'Museum' }]
  assert.deepEqual(makePollOptions('  Museum  \n\n   Garden \r\nLake\n', old, () => 'new-' + ++n), [
    { id: 'old-b', name: 'Museum' }, { id: 'old-a', name: 'Garden' }, { id: 'new-1', name: 'Lake' },
  ])
})
test('authoring rejects single, duplicate case-insensitive, too many and overly long choices', () => {
  for (const draft of ['One', 'Đồi\nđồi', 'One\n' + 'a'.repeat(121), Array.from({ length: 101 }, (_, n) => String(n)).join('\n')])
    assert.equal(makePollOptions(draft, [], () => 'fresh'), null)
})
test('vote results report zero votes, one leader, and ties without independent completion decisions', () => {
  const options = [{ id: 'a', name: 'Garden' }, { id: 'b', name: 'Museum' }]
  const empty = pollResults(options, [{ optionId: null }])
  assert.deepEqual(empty.options.map(({ percent, leading }) => [percent, leading]), [[0, false], [0, false]])
  const selected = pollResults(options, [{ optionId: 'a' }, { optionId: 'a' }, { optionId: 'b' }, { optionId: null }])
  assert.equal(selected.voted, 3)
  assert.deepEqual(selected.options.map(({ count, percent, leading }) => [count, percent, leading]), [[2, 67, true], [1, 33, false]])
  assert.deepEqual(pollResults(options, [{ optionId: 'a' }, { optionId: 'b' }]).options.map(item => item.leading), [true, true])
})
test('missing identities use localized role labels and distinct editor numbers', () => {
  assert.deepEqual([...memberLabels([
    { id: 'a', name: null, role: 'owner' }, { id: 'b', name: null, role: 'editor' },
    { id: 'c', name: 'An', role: 'editor' }, { id: 'd', name: null, role: 'editor' },
  ], 'Chủ chuyến đi', 'Người chỉnh sửa').values()], ['Chủ chuyến đi', 'Người chỉnh sửa 1', 'An', 'Người chỉnh sửa 3'])
})
