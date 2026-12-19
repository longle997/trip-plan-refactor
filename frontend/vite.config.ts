import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: {
    '/api': process.env.TRIPPLAN_API_TARGET || 'http://127.0.0.1:8000',
    // Optional self-hosted Auth service for isolated development and integration tests.
    ...(process.env.TRIPPLAN_AUTH_TARGET ? { '/auth/v1': {
      target: process.env.TRIPPLAN_AUTH_TARGET,
      rewrite: (path: string) => path.replace(/^\/auth\/v1(?=\/|$)/, ''),
    } } : {}),
  } },
})
