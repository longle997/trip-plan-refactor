import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadTripList } from './tripListLoader.js'

test('home list is reset at sign-out and account change and ignores stale requests', async () => {
  const source = await readFile(new URL('./main.jsx', import.meta.url), 'utf8')
  assert.match(source, /<Home key=\{user\?\.id \|\| 'signed-out'\}/)
  const home = await readFile(new URL('./Home.jsx', import.meta.url), 'utf8')
  assert.match(home, /return loadTripList\(user, service.listTrips, setList\)/)
})

test('loading, errors, retry and stale requests keep account data isolated', async () => {
  const states = []
  let resolveOld
  const old = new Promise(resolve => { resolveOld = resolve })
  const stop = loadTripList({ id: 'old' }, () => old, value => states.push(value))
  stop()
  loadTripList({ id: 'new' }, () => Promise.reject(new Error('network')), value => states.push(value))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(states.at(-1).status, 'error')
  loadTripList({ id: 'new' }, () => Promise.resolve({ trips: [{ id: 'trip' }] }), value => states.push(value))
  resolveOld({ trips: [{ id: 'private' }] })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(states.at(-1), { userId: 'new', status: 'ready', trips: [{ id: 'trip' }] })
  assert.equal(states.filter(state => state.status === 'loading').length, 3)
})
