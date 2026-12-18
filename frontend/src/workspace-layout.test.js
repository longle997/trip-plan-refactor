import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import { createBrowserFixtureServer, browserExecutable, waitForVisualState } from './browserFixture.js'

test('workspace actions align across itinerary and settlement at desktop and touch widths', { skip: !browserExecutable, timeout: 65000 }, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const fixture = await createBrowserFixtureServer()
  const { server } = fixture
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: browserExecutable, headless: true })
    for (const width of [360, 390, 1280]) {
      const mobile = width <= 390
      const page = await browser.newPage({
        viewport: { width, height: mobile ? 844 : 720 },
        reducedMotion: 'reduce', isMobile: mobile, hasTouch: mobile,
      })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      try {
        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'networkidle' })
        await page.getByRole('button', { name: 'Tạo chuyến đi' }).first().click()
        await page.locator('dialog input[name=email]').fill('demo@tripplan.example')
        await page.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
        await page.locator('dialog input[name=title]').fill('Chuyến thử giao diện')
        await page.locator('dialog').getByRole('button', { name: 'Tạo chuyến đi' }).click()

        const nav = section => page.locator(`.section-nav[data-section=${section}]:visible`).first()
        await nav('people').click()
        await page.getByRole('button', { name: 'Thêm thành viên', exact: true }).first().click()
        await page.locator('dialog input[name=name]').fill('Thành viên thử')
        await page.locator('dialog').getByRole('button', { name: 'Thêm thành viên', exact: true }).click()
        await page.locator('dialog').waitFor({ state: 'hidden' })
        const dock = page.getByRole('group', { name: 'Thao tác của mục' })

        await nav('itinerary').click()
        const itinerary = await dock.boundingBox()
        assert.ok(itinerary)
        await nav('expenses').click()
        await page.getByRole('button', { name: 'Đóng góp & quyết toán' }).click()
        await waitForVisualState(page.locator('.expense-tabs'))
        const clippedSubtabs = await page.locator('.expense-tabs button').evaluateAll(buttons => buttons
          .map(button => {
            const box = button.getBoundingClientRect()
            const icon = button.querySelector('svg')
            const iconBox = icon.getBoundingClientRect()
            const range = document.createRange()
            range.selectNodeContents(button.querySelector('span') || button)
            const clips = [iconBox, ...range.getClientRects()].filter(rect => rect.left < box.left - 1 || rect.right > box.right + 1)
            const iconColor = getComputedStyle(icon).color
            const foreground = getComputedStyle(button).color
            return { label: button.textContent, clips: clips.map(rect => [rect.left, rect.right]), iconColor, foreground }
          }).filter(tab => tab.clips.length || tab.iconColor !== tab.foreground))
        assert.deepEqual(clippedSubtabs, [], 'each subtab label and icon fits inside its button and uses its foreground color')
        const settlement = await dock.boundingBox()
        const contribution = dock.getByRole('button', { name: 'Thêm đóng góp' })
        const split = dock.getByRole('button', { name: 'Chia tiền cuối chuyến' })
        const primary = await contribution.boundingBox()
        const secondary = await split.boundingBox()

        assert.deepEqual(await dock.locator('[data-slot="button"]').evaluateAll(buttons => buttons.map(button => button.dataset.variant)), ['default', 'outline'])
        assert.notEqual(await contribution.evaluate(el => getComputedStyle(el).backgroundColor), await split.evaluate(el => getComputedStyle(el).backgroundColor))
        assert.ok(Math.abs(primary.y - secondary.y) < 1, 'actions align in one row')
        assert.ok(Math.abs((settlement.x + settlement.width) - (itinerary.x + itinerary.width)) < 1, 'same right edge')
        if (mobile) {
          const tabs = await page.locator('.sections-bar').boundingBox()
          assert.equal(itinerary.y, settlement.y, 'dock must not jump when switching sections')
          assert.ok(settlement.y + settlement.height <= tabs.y + 1, 'dock belongs directly above navigation')
          assert.ok(primary.height >= 44 && secondary.height >= 44, 'phone tap targets must be at least 44 CSS pixels tall')
          const toast = await page.locator('.toast').boundingBox()
          assert.ok(toast.y + toast.height < settlement.y, 'toast must clear both the dock and section navigation')
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)

        await contribution.click()
        assert.equal(await page.getByLabel('Số tiền (VND)').getAttribute('name'), 'amount')
        await page.keyboard.press('Escape')
        await page.locator('dialog').waitFor({ state: 'hidden' })
        assert.equal(await contribution.evaluate(button => document.activeElement === button), true)
        assert.deepEqual(errors, [])
        if (process.env.TRIPPLAN_SCREENSHOT_DIR) {
          await mkdir(process.env.TRIPPLAN_SCREENSHOT_DIR, { recursive: true })
          await page.screenshot({ path: join(process.env.TRIPPLAN_SCREENSHOT_DIR, `settlement-${width}.png`) })
          await nav('itinerary').click()
          await page.screenshot({ path: join(process.env.TRIPPLAN_SCREENSHOT_DIR, `itinerary-${width}.png`) })
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await fixture.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
