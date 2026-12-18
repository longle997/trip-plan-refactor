import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

import { createBrowserFixtureServer, browserExecutable as chrome } from './browserFixture.js'

test('motion respects reduced motion, dialog dismissal and itinerary day selection', { skip: !chrome }, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const fixture = await createBrowserFixtureServer()
  const { server } = fixture
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const address = server.httpServer.address()
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const page = await browser.newPage({ reducedMotion })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Tạo chuyến đi' }).first().click()
      const dialog = page.locator('dialog')
      await dialog.waitFor()
      const animation = await dialog.evaluate(element => getComputedStyle(element).animationName)
      assert.equal(animation, reducedMotion === 'reduce' ? 'none' : 'sheet-rise')
      await page.keyboard.press('Escape')
      assert.equal(await dialog.count(), 0)
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.getByText('Mở chuyến đi mẫu').click()
      await page.locator('.work-area').waitFor()
      await page.locator('.sidebar .section-nav[data-section=people]').click()
      const transition = await page.locator('.work-area').evaluate(element => {
        const animation = element.getAnimations()[0]
        return animation ? { duration: animation.effect.getTiming().duration, opacity: Number(animation.effect.getKeyframes()[0].opacity) } : null
      })
      if (reducedMotion === 'reduce') assert.equal(transition, null)
      else {
        assert.ok(transition && transition.duration >= 150 && transition.duration <= 220)
        assert.ok(transition.opacity === 0)
      }
      await page.close()
    }
    const page = await browser.newPage({ reducedMotion: 'reduce' })
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Tạo chuyến đi' }).first().click()
    await page.locator('dialog input[name=email]').fill('demo@tripplan.example')
    await page.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
    await page.locator('dialog input[name=title]').fill('Chuyến đi thử')
    await page.locator('dialog').getByRole('button', { name: 'Tạo chuyến đi' }).click()
    await page.getByRole('button', { name: 'Thêm ngày', exact: true }).first().click()
    await page.locator('dialog').getByRole('button', { name: 'Thêm ngày', exact: true }).click()
    await page.getByRole('button', { name: 'Ngày trước' }).click()
    await page.getByRole('button', { name: 'Thêm hoạt động' }).first().click()
    await page.locator('dialog input[name=name]').fill('Hoạt động thử')
    await page.locator('dialog select[name=dayId]').selectOption({ label: 'Ngày 2' })
    await page.locator('dialog').getByRole('button', { name: 'Thêm hoạt động' }).click()
    await page.locator('dialog').waitFor({ state: 'hidden' })
    assert.match(await page.locator('.day-current').innerText(), /Ngày 1/)
    await page.getByRole('button', { name: 'Ngày tiếp theo' }).click()
    await page.locator('.motion-new-row').waitFor()
    await page.getByRole('button', { name: 'Cài đặt ngày' }).first().click()
    await page.locator('dialog input[type=checkbox]').last().check()
    await page.locator('dialog').getByRole('button', { name: 'Lưu' }).click()
    await page.getByRole('button', { name: 'Thêm hoạt động' }).first().click()
    await page.locator('dialog input[name=name]').fill('Hoạt động ngày còn lại')
    await page.locator('dialog').getByRole('button', { name: 'Thêm hoạt động' }).click()
    await page.locator('.motion-new-row').waitFor()
    await page.locator('.motion-new-row').waitFor({ state: 'detached', timeout: 5000 })
    await page.close()
  } finally {
    await browser?.close()
    await fixture.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
