import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { chromium } from 'playwright'

export const browserExecutable = process.env.TRIPPLAN_CHROMIUM_PATH ||
  ['/usr/bin/google-chrome', chromium.executablePath()].find(existsSync)

export async function waitForVisualState(locator) {
  await locator.evaluate(async element => {
    await document.fonts.ready
    // Flush styles so CSS transitions are observable before taking measurements.
    element.getBoundingClientRect()
    await Promise.allSettled(element.getAnimations({ subtree: true }).map(animation => animation.finished))
  })
}

export async function createBrowserFixtureServer() {
  const cacheDir = await mkdtemp(join(tmpdir(), 'tripplan-vite-test-'))
  try {
    const server = await createServer({ cacheDir, server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'silent' })
    return {
      server,
      async close() {
        try { await server.close() }
        finally { await rm(cacheDir, { recursive: true, force: true }) }
      },
    }
  } catch (error) {
    await rm(cacheDir, { recursive: true, force: true })
    throw error
  }
}
