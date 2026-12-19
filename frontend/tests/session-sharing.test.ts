import assert from 'node:assert/strict'
import test from 'node:test'
import { sessionApi, tripApi } from '../src/shared/lib/api.ts'
import { parseReadOnlyKey, readOnlyLink } from '../src/features/sharing/share-link.ts'

test('the read-only URL is fresh, scoped to the current origin and encodes its key', () => {
  const link = readOnlyLink('http://127.0.0.1:5173', 'my trip', 'a+b &?')
  assert.equal(link, 'http://127.0.0.1:5173/trips/my%20trip?key=a%2Bb+%26%3F')
  assert.equal(parseReadOnlyKey(new URL(link).search), 'a+b &?')
  assert.equal(parseReadOnlyKey('?key=A&key=B'), undefined)
  assert.equal(parseReadOnlyKey('?token=A'), undefined)
  assert.equal(parseReadOnlyKey('?key='), undefined)
})

test('real session endpoints use same-origin cookies and never submit a password or a JSON payload', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    calls.push([input, options])
    return Response.json({ signedIn: options?.method !== 'DELETE' })
  })
  assert.deepEqual(await sessionApi.get(), { signedIn: true })
  assert.deepEqual(await sessionApi.signIn(), { signedIn: true })
  assert.deepEqual(await sessionApi.signOut(), { signedIn: false })
  assert.deepEqual(calls.map(([url, options]) => [url, options?.method ?? 'GET']), [
    ['/api/session', 'GET'], ['/api/session', 'POST'], ['/api/session', 'DELETE']
  ])
  for (const [, options] of calls) {
    assert.equal(options?.credentials, 'same-origin')
    assert.equal(options?.body, undefined)
    assert.equal(new Headers(options?.headers).get('Content-Type'), null)
  }
})

test('read-only key goes only to trip detail, never in URLs, list, or share-link mutation', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    calls.push([input, options])
    return Response.json({ key: 'fresh' })
  })
  await tripApi.get('my trip', undefined, 'original')
  await tripApi.get('my trip')
  await tripApi.list()
  assert.deepEqual(await tripApi.createShareLink('my trip'), { key: 'fresh' })
  assert.deepEqual(calls.map(([url, options]) => [url, new Headers(options?.headers).get('X-Trip-View-Key')]), [
    ['/api/trips/my%20trip', 'original'],
    ['/api/trips/my%20trip', null],
    ['/api/trips', null],
    ['/api/trips/my%20trip/share-link', null],
  ])
  assert.equal(calls[3][1]?.method, 'POST')
  assert.equal(calls[0][1]?.referrerPolicy, 'no-referrer')
})
