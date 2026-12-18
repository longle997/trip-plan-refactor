import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

import { createBrowserFixtureServer, browserExecutable as chrome, waitForVisualState } from './browserFixture.js'

test('mobile day strip, subtab selection and itinerary actions retain their layout', { skip: !chrome, timeout: 60000 }, async () => {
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
    await page.getByText('Mở chuyến đi mẫu').click()
    await page.locator('.work-area').waitFor()
    const mobileDays = page.locator('.mobile-day-navigation')
    assert.equal(await mobileDays.isVisible(), true)
    assert.equal(await page.locator('.day-stepper').isVisible(), false)
    const all = mobileDays.getByRole('button', { name: 'Tất cả ngày' })
    const strip = mobileDays.locator('.mobile-day-strip')
    const assertCentered = async () => {
      const distance = await strip.evaluate(element => {
        const viewport = element.getBoundingClientRect()
        const selected = element.querySelector('[aria-pressed="true"]').getBoundingClientRect()
        return Math.abs((viewport.left + viewport.right - selected.left - selected.right) / 2)
      })
      assert.ok(distance < 2, `selected day is ${distance}px from the center`)
    }
    await assertCentered()
    const assertOpacity = async (button, opacity) => {
      await waitForVisualState(button)
      assert.equal(await button.evaluate(e => getComputedStyle(e).opacity), opacity)
    }
    await assertOpacity(strip.locator('[aria-pressed="true"]'), '1')
    await assertOpacity(strip.locator('[aria-pressed="false"]').first(), '0.6')
    const allRect = await all.boundingBox()
    const stripRect = await strip.boundingBox()
    assert.ok(allRect.x + allRect.width <= stripRect.x)
    await mobileDays.getByRole('button', { name: /Ngày 2/ }).focus()
    await page.keyboard.press('Enter')
    assert.equal(await mobileDays.getByRole('button', { name: /Ngày 2/ }).getAttribute('aria-pressed'), 'true')
    await assertCentered()
    await all.click()
    assert.equal(await all.getAttribute('aria-pressed'), 'true')
    await assertOpacity(strip.locator('button').first(), '1')
    await mobileDays.getByRole('button', { name: /Ngày 1/ }).click()
    const actions = page.locator('.itinerary-mobile-actions:visible').first()
    const map = await actions.locator('.map-link').boundingBox()
    const note = await actions.locator('summary').boundingBox()
    assert.ok(note.x - (map.x + map.width) >= 16)
    const green = 'rgb(25, 77, 58)'
    const assertGreen = async button => {
      await waitForVisualState(button)
      assert.equal(await button.evaluate(e => getComputedStyle(e).backgroundColor), green)
    }
    await assertGreen(page.getByRole('button', { name: 'Theo buổi' }))
    await page.getByRole('button', { name: 'Theo giờ' }).click()
    await assertGreen(page.getByRole('button', { name: 'Theo giờ' }))
    for (const [section, selected, alternate] of [['expenses', 'Khoản chi', 'Đóng góp & quyết toán'], ['transit', 'Phương tiện', 'Xe thuê'], ['favourite', 'Check-in', 'Ăn uống']]) {
      await page.locator(`.section-nav[data-section=${section}]:visible`).first().click()
      await assertGreen(page.getByRole('button', { name: selected, exact: section !== 'favourite' }).first())
      const option = page.getByRole('button', { name: alternate, exact: section !== 'favourite' }).first()
      await option.click()
      await assertGreen(option)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.section-nav[data-section=itinerary]:visible').first().click()
    assert.equal(await page.locator('.day-stepper').isVisible(), true)
    assert.equal(await mobileDays.isVisible(), false)
    await page.close()
    const owner = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await owner.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'networkidle' })
    await owner.getByRole('button', { name: 'Đăng nhập', exact: true }).first().click()
    await owner.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
    await owner.getByText('Mở chuyến đi mẫu').click()
    await owner.locator('.work-area').waitFor()
    for (let index = 0; index < 4; index++) {
      await owner.getByRole('button', { name: 'Thêm ngày', exact: true }).first().dispatchEvent('click')
      await owner.locator('dialog form').evaluate(form => form.requestSubmit())
      await owner.locator('dialog').waitFor({ state: 'hidden' })
    }
    const visibility = await owner.locator('.mobile-day-strip').evaluate(element => {
      const strip = element.getBoundingClientRect()
      const selected = element.querySelector('[aria-pressed="true"]').getBoundingClientRect()
      return { stripLeft: strip.left, stripRight: strip.right, selectedLeft: selected.left, selectedRight: selected.right }
    })
    assert.ok(visibility.selectedLeft >= visibility.stripLeft - 1 && visibility.selectedRight <= visibility.stripRight + 1)
    const lastCenterDistance = await owner.locator('.mobile-day-strip').evaluate(element => {
      const strip = element.getBoundingClientRect()
      const selected = element.querySelector('[aria-pressed="true"]').getBoundingClientRect()
      return Math.abs((strip.left + strip.right - selected.left - selected.right) / 2)
    })
    assert.ok(lastCenterDistance < 2, `last day is ${lastCenterDistance}px from the center`)
    assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    const scrollStrip = owner.locator('.mobile-day-strip')
    const bounds = await scrollStrip.boundingBox()
    const beforeSwipe = await scrollStrip.evaluate(element => element.scrollLeft)
    const client = await owner.context().newCDPSession(owner)
    const x = bounds.x + 30
    const y = bounds.y + bounds.height / 2
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 8; step++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step * 15, y }] })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    assert.ok(await scrollStrip.evaluate(element => element.scrollLeft) < beforeSwipe)
    await owner.close()
  } finally {
    await browser?.close()
    await fixture.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
