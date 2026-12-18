import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('member updates retain a one-time owner link only for the same trip and role', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { preserveIssuedShareKey } = await server.ssrLoadModule('/src/TripDialogs.jsx')
    const before = { role: 'owner', trip: { id: 'one', revision: 1, shareKey: 'token' } }
    const next = { role: 'owner', trip: { id: 'one', revision: 2, members: ['a'] } }
    assert.equal(preserveIssuedShareKey(before, next).trip.shareKey, 'token')
    assert.equal(preserveIssuedShareKey(before, { role: 'owner', trip: { id:'two' } }).trip.shareKey, undefined)
    assert.equal(preserveIssuedShareKey(before, { role: 'viewer', trip: { id:'one' } }).trip.shareKey, undefined)
  } finally { await server.close() }
})
