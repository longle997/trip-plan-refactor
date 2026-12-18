import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('integrated service exposes password sign-up and verification resend', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom', define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') } })
  try {
    const service = await server.ssrLoadModule('/src/service.js')
    assert.equal(typeof service.signUp, 'function')
    assert.equal(typeof service.resendVerification, 'function')
    assert.equal(typeof service.requestPasswordReset, 'function')
    assert.equal(typeof service.updatePassword, 'function')
  } finally { await server.close() }
})

test('password sign-in uses Supabase and rejects unconfirmed accounts', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), body: options.body ? JSON.parse(options.body) : null })
    if (String(url).includes('/logout')) return new Response(null, { status: 204 })
    return new Response(JSON.stringify({ access_token: 'test-token', refresh_token: 'refresh', expires_in: 3600, token_type: 'bearer', user: { id: 'user-1', email: 'user@example.test', email_confirmed_at: null } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom', define: {
    'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:54321'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('test-key'),
  } })
  try {
    const service = await server.ssrLoadModule('/src/service.js')
    await assert.rejects(service.signIn('USER@example.test', 'test-password'), /xác nhận email/)
    assert.match(calls[0].url, /auth\/v1\/token\?grant_type=password/)
    assert.deepEqual(calls[0].body, { email: 'user@example.test', password: 'test-password', gotrue_meta_security: {} })
  } finally { await server.close(); globalThis.fetch = originalFetch }
})

test('registration requires a display name and sends it as Supabase metadata', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const calls = []
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), body: options.body ? JSON.parse(options.body) : null })
    return new Response(JSON.stringify({ user: { id: 'user-1', email: 'user@example.test' }, session: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom', define: {
    'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:54321'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('test-key'),
  } })
  try {
    const service = await server.ssrLoadModule('/src/service.js')
    await assert.rejects(service.signUp('user@example.test','password','  '), /Nhập tên/)
    globalThis.window = { location: { href: 'http://localhost/', pathname: '/', origin: 'http://localhost' }, localStorage: { setItem() {}, getItem() { return null }, removeItem() {} } }
    await service.signUp('User@example.test','password','  An Nguyễn  ')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].body.email, 'user@example.test')
    assert.equal(calls[0].body.data.display_name, 'An Nguyễn')
  } finally { await server.close(); globalThis.fetch = originalFetch; globalThis.window = originalWindow }
})
