import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Minimal IndexedDB substitute for exercising the service's transaction boundary.
function indexedDb() {
  const records = new Map()
  const db = {
    createObjectStore() {},
    transaction() {
      const tx = {
        objectStore() { return {
          get(id) {
            const request = {}
            queueMicrotask(() => { request.result = records.get(id); request.onsuccess(); if (!tx.aborted) queueMicrotask(() => tx.oncomplete()) })
            return request
          },
          put(value) { records.set(value.id, structuredClone(value)); queueMicrotask(() => tx.oncomplete()) },
          delete(id) { records.delete(id) },
        } },
        abort() { tx.aborted = true; queueMicrotask(() => tx.onabort()) },
      }
      return tx
    },
  }
  return { open() { const request = { result: db }; queueMicrotask(() => { request.onupgradeneeded(); request.onsuccess() }); return request } }
}

test('only the owner can delete a current trip, which then becomes inaccessible', async () => {
  globalThis.indexedDB = indexedDb()
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('') } })
  try {
    const service = await server.ssrLoadModule('/src/service.js')
    const owner = { id: 'owner@example.com' }
    const { trip } = await service.createTrip({ title: 'Kyoto', mode: 'parts' }, owner)
    const withMember = (await service.updateMembership(trip, owner, 'editor@example.com')).trip
    assert.equal(typeof service.deleteTrip, 'function', 'service must provide trip removal')
    await assert.rejects(service.deleteTrip(withMember, { id: 'editor@example.com' }))
    await assert.rejects(service.deleteTrip(trip, owner), error => error.code === 'revision_conflict')
    assert.equal((await service.getTrip(trip.id, '', owner)).trip.title, 'Kyoto')
    await service.deleteTrip(withMember, owner)
    await assert.rejects(service.getTrip(trip.id, '', owner))
    const sampleLink = await service.openSample()
    const sampleOwner = { id: 'demo@tripplan.example' }
    const oldSample = (await service.getTrip(sampleLink.id, '', sampleOwner)).trip
    await service.deleteTrip(oldSample, sampleOwner)
    await service.openSample()
    await assert.rejects(service.deleteTrip(oldSample, sampleOwner), error => error.code === 'revision_conflict')
    await assert.rejects(service.saveTrip(oldSample, '', sampleOwner), error => error.code === 'revision_conflict')
    await assert.rejects(service.rotateShare(oldSample, sampleOwner), error => error.code === 'revision_conflict')
    assert.ok((await service.getTrip(sampleLink.id, '', sampleOwner)).trip)
  } finally { await server.close(); delete globalThis.indexedDB }
})

test('regranting in demo mode does not restore a deleted linked participant', async () => {
  globalThis.indexedDB = indexedDb()
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('') } })
  try {
    const service = await server.ssrLoadModule('/src/service.js')
    const owner = { id: 'owner@example.com' }
    const { trip } = await service.createTrip({ title: 'Trip', mode: 'parts' }, owner)
    const added = (await service.updateMembership(trip, owner, 'editor@example.com')).trip
    assert.equal(added.people.length, 1)
    const deleted = (await service.saveTrip({ ...added, people: [] }, '', owner)).trip
    const repeated = (await service.updateMembership(deleted, owner, 'editor@example.com')).trip
    assert.equal(repeated.people.length, 0)
  } finally { await server.close(); delete globalThis.indexedDB }
})
