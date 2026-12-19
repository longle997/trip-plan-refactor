import { test } from 'node:test'
import assert from 'node:assert/strict'
import { authReturn } from '../src/features/session/auth-return.ts'

test('only dedicated verification and recovery paths exchange an authorization code', () => {
  assert.deepEqual(authReturn(new URL('https://tripplan.example/auth/verify?code=test')), { recovery: false, code: 'test' })
  assert.deepEqual(authReturn(new URL('https://tripplan.example/auth/recovery?code=test')), { recovery: true, code: 'test' })
  assert.equal(authReturn(new URL('https://tripplan.example/trips/trip?code=test')), null)
})

test('missing or rejected returns do not confer a session', () => {
  assert.deepEqual(authReturn(new URL('https://tripplan.example/auth/recovery')), { recovery: true, code: null })
  assert.deepEqual(authReturn(new URL('https://tripplan.example/auth/verify?error=expired&code=test')), { recovery: false, code: null })
})
