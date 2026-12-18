import test from 'node:test'
import assert from 'node:assert/strict'
import { rememberAuthReturn, restoreAuthReturn } from './authReturn.js'

function storage() {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
}
const origin = 'https://trip.example'
const marker = '00000000-0000-4000-8000-000000000001'
const trip = { origin, href: `${origin}/#/trip/abc-123?k=secret`, hash: '#/trip/abc-123?k=secret' }

test('only the matching email callback restores a pending route', () => {
  const state = storage()
  rememberAuthReturn(state, trip, marker, 1000)
  const unrelatedHome = { origin, href: `${origin}/`, hash: '' }
  const source = { ...trip }
  const emailTab = { origin, href: `${origin}/?tripplan_auth_return=${marker}#access_token=auth`, hash: '#access_token=auth' }
  assert.equal(restoreAuthReturn(state, unrelatedHome, null, 2000), false)
  assert.equal(restoreAuthReturn(state, source, null, 2000), false)
  assert.equal(restoreAuthReturn(state, emailTab, 'wrong-marker', 2000), false)
  assert.equal(restoreAuthReturn(state, emailTab, marker, 2000), true)
  assert.equal(emailTab.hash, '#/trip/abc-123?k=secret')
  assert.equal(restoreAuthReturn(state, emailTab, marker, 2001), false)
})

test('expired routes are removed and a currently open trip is not replaced', () => {
  const state = storage()
  rememberAuthReturn(state, trip, marker, 1000)
  assert.equal(restoreAuthReturn(state, { origin, href: `${origin}/`, hash: '' }, marker, 1000 + 31 * 60 * 1000), false)
  rememberAuthReturn(state, trip, marker, 1000)
  const current = { origin, href: `${origin}/#/trip/other?k=key`, hash: '#/trip/other?k=key' }
  assert.equal(restoreAuthReturn(state, current, marker, 2000), false)
  assert.equal(current.hash, '#/trip/other?k=key')
})
