import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

import { createBrowserFixtureServer, browserExecutable as chrome } from './browserFixture.js'

test('mobile search keeps suggestions clear and resets queries across subtabs', { skip: !chrome, timeout: 60000 }, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const fixture = await createBrowserFixtureServer()
  const { server } = fixture
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).first().click()
    await page.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
    await page.getByText('Mở chuyến đi mẫu').click()
    await page.locator('.work-area').waitFor()
    await page.locator('.section-nav[data-section=expenses]:visible').first().click()
    const input = page.getByRole('combobox')
    await input.fill('Lena')
    assert.ok(await page.getByRole('listbox').isVisible())
    assert.equal(await page.locator('.sections-bar').isVisible(), false)
    assert.equal(await page.locator('.sticky-add').first().isVisible(), false)
    await page.evaluate(() => window.scrollBy(0, 160))
    assert.equal(await page.locator('.sections-bar').isVisible(), false)
    assert.equal(await page.locator('.sticky-add').first().isVisible(), false)
    await page.getByRole('listbox').getByRole('button', { name: 'Lena' }).tap()
    assert.equal(await input.inputValue(), 'Lena')
    assert.equal(await page.getByRole('listbox').count(), 0)
    assert.equal(await input.getAttribute('aria-expanded'), 'false')
    await input.fill('Len')
    assert.ok(await page.getByRole('listbox').isVisible())
    await input.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    assert.equal(await input.inputValue(), 'Lena')
    assert.equal(await page.getByRole('listbox').count(), 0)
    assert.equal(await input.evaluate(element => element === document.activeElement), true)
    await page.getByRole('button', { name: 'Xóa tìm kiếm' }).tap()
    assert.equal(await input.inputValue(), '')
    assert.equal(await input.evaluate(element => element === document.activeElement), true)
    assert.equal(await page.getByRole('listbox').count(), 0)
    await input.fill('Lena')
    await page.getByRole('button', { name: 'Đóng góp & quyết toán' }).click()
    await page.getByRole('button', { name: 'Khoản chi', exact: true }).click()
    assert.equal(await page.getByRole('combobox').inputValue(), '')
    await page.locator('.section-nav[data-section=favourite]:visible').first().click()
    const favourite = page.getByRole('combobox')
    await favourite.fill('cafe')
    await page.getByRole('button', { name: /Ăn uống/ }).first().click()
    assert.equal(await page.getByRole('combobox').inputValue(), '')
    await page.getByRole('combobox').fill('tea')
    await page.getByRole('button', { name: /Check-in/ }).first().click()
    assert.equal(await page.getByRole('combobox').inputValue(), '')
    assert.equal(await page.locator('.sections-bar').isVisible(), true)
    await page.close()
  } finally {
    await browser?.close()
    await fixture.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
