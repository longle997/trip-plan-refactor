import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accessAfterPollFailure, shouldApplyPolledTrip } from '../src/features/workspace/trip-refresh.ts'

test('30s refresh applies newer revisions and fail-closes on a role downgrade', () => {
  const editor = { revision: 4, access: 'editor' as const }
  assert.equal(shouldApplyPolledTrip(editor, { revision: 5, access: 'editor' }, false), true)
  assert.equal(shouldApplyPolledTrip(editor, { revision: 4, access: 'editor' }, false), false)
  assert.equal(shouldApplyPolledTrip(editor, { revision: 3, access: 'editor' }, false), false)
  assert.equal(shouldApplyPolledTrip(editor, { revision: 3, access: 'viewer' }, false), true)
  assert.equal(shouldApplyPolledTrip(editor, { revision: 6, access: 'editor' }, true), false)
  assert.equal(accessAfterPollFailure(403, 'owner'), 'viewer')
  assert.equal(accessAfterPollFailure(401, 'editor'), 'viewer')
  assert.equal(accessAfterPollFailure(500, 'editor'), 'editor')
})
