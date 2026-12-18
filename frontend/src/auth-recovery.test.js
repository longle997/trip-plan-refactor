import test from 'node:test'
import assert from 'node:assert/strict'
import { createRecoveryWatcher } from './authRecovery.js'

test('recovery emitted before the UI subscribes is delivered once', () => {
  let notify
  const client = { auth: { onAuthStateChange: callback => { notify = callback } } }
  const watcher = createRecoveryWatcher(client)
  notify('PASSWORD_RECOVERY', { user: { id: 'user' } })
  let count = 0
  const stop = watcher.listen(() => count++)
  assert.equal(count, 1)
  notify('SIGNED_IN', { user: { id: 'user' } })
  assert.equal(count, 1)
  stop()
})
