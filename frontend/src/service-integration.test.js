import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('integrated upload uses the configured API path for all three requests', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
  })
  const originalFetch = globalThis.fetch
  const originalBitmap = globalThis.createImageBitmap
  const calls = []
  const file = { name: 'photo.png', type: 'image/png', size: 4_500_000 }
  try {
    globalThis.createImageBitmap = async () => ({ close() {} })
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      if (calls.length === 1) return new Response(JSON.stringify({ id: 'asset-1', url: 'https://untrusted.example/upload', headers: { 'X-Trip-Upload-Ticket': 'ticket' } }), { status: 200 })
      if (calls.length === 2) return new Response(null, { status: 200 })
      return new Response(JSON.stringify({ id: 'asset-1' }), { status: 200 })
    }
    const { uploadImage } = await server.ssrLoadModule('/src/service.js')
    await assert.rejects(uploadImage({ ...file, size: 4_500_001 }, { id: 'trip-1' }), /4,5 MB/)
    assert.deepEqual(await uploadImage(file, { id: 'trip-1' }), { id: 'asset-1' })
    assert.deepEqual(calls.map(call => [call.url, call.options.method]), [
      ['/api/trips/trip-1/uploads', 'POST'],
      ['/api/trips/trip-1/uploads/asset-1/data', 'PUT'],
      ['/api/trips/trip-1/uploads/asset-1/complete', 'POST'],
    ])
    assert.equal(calls[1].options.headers['X-Trip-Upload-Ticket'], 'ticket')
    assert.equal(calls[1].options.body, file)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.createImageBitmap = originalBitmap
    await server.close()
  }
})
