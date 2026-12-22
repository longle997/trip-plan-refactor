import assert from 'node:assert/strict'
import test from 'node:test'
import { sessionApi, tripApi } from '../src/shared/lib/api.ts'
import { hashSection, parseReadOnlyKey, readOnlyLink, sectionHash } from '../src/features/sharing/share-link.ts'

test('the read-only URL keeps its key in the fragment, which is never sent to a server', () => {
  const link = new URL(readOnlyLink('http://127.0.0.1:5173', 'my trip', 'a+b &?'))
  assert.equal(link.pathname + link.search, '/trips/my%20trip')
  assert.equal(link.hash, '#key=a%2Bb+%26%3F')
  assert.equal(parseReadOnlyKey(link.hash), 'a+b &?')
  assert.equal(parseReadOnlyKey('#key=A&key=B'), undefined)
  assert.equal(parseReadOnlyKey('#token=A'), undefined)
  assert.equal(parseReadOnlyKey('#key='), undefined)
  assert.equal(parseReadOnlyKey('#lodging'), undefined)
})

test('changing section keeps a viewer key and leaves other addresses plain', () => {
  assert.equal(sectionHash('lodging', ''), '#lodging')
  assert.equal(sectionHash('lodging', '#members'), '#lodging')
  assert.equal(sectionHash('lodging', '#key=secret'), '#key=secret&section=lodging')
  assert.equal(sectionHash('members', '#key=secret&section=lodging'), '#key=secret&section=members')
  assert.equal(hashSection('#lodging'), 'lodging')
  assert.equal(hashSection('#key=secret&section=lodging'), 'lodging')
  assert.equal(hashSection('#key=secret'), '')
  assert.equal(parseReadOnlyKey(sectionHash('lodging', '#key=secret')), 'secret')
})

test('session status is read-only and never submits a password or JSON payload', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    calls.push([input, options])
    return Response.json({ signedIn: options?.method !== 'DELETE' })
  })
  assert.deepEqual(await sessionApi.get(), { signedIn: true })
  assert.deepEqual(calls.map(([url, options]) => [url, options?.method ?? 'GET']), [
    ['/api/session', 'GET']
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

test('editor controls send private membership requests, not viewer links', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    calls.push([input, options])
    return Response.json([])
  })
  await tripApi.listEditors('my trip')
  await tripApi.changeEditor('my trip', 'test@example.test', false)
  await tripApi.changeEditor('my trip', 'test@example.test', false, 'existing')
  await tripApi.changeEditor('my trip', 'test@example.test', false, null)
  await tripApi.changeEditor('my trip', 'test@example.test', true)
  assert.deepEqual(calls.map(([url, options]) => [url, options?.method ?? 'GET', options?.body]), [
    ['/api/trips/my%20trip/editors', 'GET', undefined],
    ['/api/trips/my%20trip/editors', 'POST', '{"email":"test@example.test"}'],
    ['/api/trips/my%20trip/editors', 'POST', '{"email":"test@example.test","rosterMemberId":"existing"}'],
    ['/api/trips/my%20trip/editors', 'POST', '{"email":"test@example.test","rosterMemberId":null}'],
    ['/api/trips/my%20trip/editors', 'DELETE', '{"email":"test@example.test"}'],
  ])
  assert.ok(calls.every(([, options]) => new Headers(options?.headers).get('X-Trip-View-Key') === null))
})

test('day changes and confirmed deletions send stable IDs, not calendar dates', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options?: RequestInit) => {
    calls.push([url, options])
    return options?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ days: [] })
  })
  await tripApi.addDay('trip', null, 2)
  await tripApi.saveDays('trip', {
    days: [{ id: 'day-a', date: '2027-02-20' }], removedDayIds: ['day-c'], confirm: true, expectedRevision: 3,
  })
  await tripApi.deleteActivity('trip', 'day-b', 'activity-a', 5)
  assert.deepEqual(calls.map(([url, options]) => [url, options?.method, JSON.parse(String(options?.body))]), [
    ['/api/trips/trip/days', 'POST', { date: null, expectedRevision: 2 }],
    ['/api/trips/trip/days', 'PUT', {
      days: [{ id: 'day-a', date: '2027-02-20' }], removedDayIds: ['day-c'], confirm: true, expectedRevision: 3,
    }],
    ['/api/trips/trip/days/day-b/activities/activity-a', 'DELETE', { expectedRevision: 5, confirm: true }],
  ])
})

test('trip settings save the title and default schedule with the revision being edited', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options?: RequestInit) => {
    calls.push([url, options])
    return Response.json({ title: 'Revised tour', itineraryMode: 'chronological' })
  })
  await tripApi.saveSettings('trip', { title: 'Revised tour', itineraryMode: 'chronological', expectedRevision: 7 })
  assert.deepEqual(calls.map(([url, options]) => [url, options?.method, JSON.parse(String(options?.body))]), [
    ['/api/trips/trip/settings', 'PUT', { title: 'Revised tour', itineraryMode: 'chronological', expectedRevision: 7 }],
  ])
})

test('column settings bind deletion to explicit IDs and the snapshot revision', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options?: RequestInit) => {
    calls.push([url, options])
    return Response.json({ columns: [] })
  })
  await tripApi.saveColumns('trip', { columns: [], confirmRemovedIds: ['removed'], expectedRevision: 11 })
  assert.deepEqual(calls.map(([url, options]) => [url, options?.method, JSON.parse(String(options?.body))]), [
    ['/api/trips/trip/columns', 'PUT', { columns: [], confirmRemovedIds: ['removed'], expectedRevision: 11 }],
  ])
})

test('protected attachment reads use the matching trip path and never put a view key in the URL', async t => {
  const calls: [string, RequestInit | undefined][] = []
  t.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    calls.push([input, options])
    return input.endsWith('/attachments') ? Response.json([]) :
      new Response('fixture', { headers: { 'Content-Type': 'image/png' } })
  })
  await tripApi.listAttachments('my trip', undefined, 'private')
  assert.equal((await tripApi.readAttachment('my trip', 'an image', 'image/png', undefined, 'private')).type, 'image/png')
  assert.deepEqual(calls.map(([url, options]) => [url, new Headers(options?.headers).get('X-Trip-View-Key'),
    options?.referrerPolicy, options?.cache]), [
    ['/api/trips/my%20trip/attachments', 'private', 'no-referrer', 'no-store'],
    ['/api/trips/my%20trip/attachments/an%20image', 'private', 'no-referrer', 'no-store'],
  ])
})

test('pasted trip links return a canonical local path with one opaque key', async () => {
  const { pastedTripPath } = await import('../src/features/sharing/share-link.ts')
  const origin = 'https://trip.example'
  const path = '/trips/0476891a-4958-48e6-9a5f-50a02d69dd0c#key=valid_key-123'
  assert.equal(pastedTripPath(' ' + origin + path + ' ', origin), path)
  assert.equal(pastedTripPath(path, origin), path)
  assert.equal(pastedTripPath(origin + path + '&section=lodging', origin), path)
  for (const invalid of [
    'javascript:alert(1)', 'https://other.example' + path, '//' + 'trip.example' + path,
    origin + ':444' + path, 'https://user@trip.example' + path, path + '&key=duplicate',
    path + '&foo=bar', path + '#settings', path.replace('valid_key-123', ''),
    path.replace('#key=', '?key='), path.replace('valid_key-123', 'a%0Ab'), path.replace('/trips/', '/other/'),
    path.replace('/trips/', '/other/../trips/'), path.replace('0476891a-4958-48e6-9a5f-50a02d69dd0c', 'invalid'),
  ]) assert.equal(pastedTripPath(invalid, origin), undefined, invalid)
})
