/**
 * Desktop/mobile browser integration with a local HTTP TripPlan backend.
 * Use only with a disposable database and synthetic auth account.
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const base = new URL(process.env.TRIPPLAN_TEST_FRONTEND_URL)
assert.equal(base.hostname, '127.0.0.1', 'This scenario writes to a disposable loopback server only')
const email = process.env.TRIPPLAN_TEST_EMAIL
const password = process.env.TRIPPLAN_TEST_PASSWORD
assert.ok(email?.endsWith('@example.test') && password, 'Use a synthetic fixture account')
const evidence = process.env.TRIPPLAN_TEST_SCREENSHOTS || join(tmpdir(), 'tripplan-integration')
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE })
const isTripApi = response => new URL(response.url()).pathname.startsWith('/api/trips')

try {
  for (const profile of [
    { label: 'desktop', width: 1280, height: 720, mobile: false },
    { label: 'mobile', width: 390, height: 844, mobile: true },
  ]) {
    const { label, width, height, mobile } = profile
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' })
    const page = await context.newPage()
    page.setDefaultTimeout(9000)
    const errors = []
    const completedCalls = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => {
      if (isTripApi(response)) completedCalls.push([response.request().method(), response.status()])
    })
    const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).first().click()
    const dialog = page.getByRole('dialog')
    const save = async name => {
      const response = page.waitForResponse(response => isTripApi(response) && response.request().method() === 'PUT')
      await click(name, dialog)
      const result = await response
      assert.equal(result.status(), 200, (await result.text()).slice(0, 200))
      assert.match(result.request().headers()['if-match'] || '', /^"\d+"$/)
      await dialog.waitFor({ state: 'hidden' })
      return (await result.json()).trip
    }
    const nav = section => page.locator(`${mobile ? '.sections' : '.sidebar'} [data-section="${section}"]`).click()
    await page.goto(base.href)
    await click('Tạo chuyến đi')
    await dialog.locator('input[name=email]').fill(email)
    await dialog.locator('input[name=password]').fill(password)
    await click('Đăng nhập', dialog)
    const title = `Kiểm thử tích hợp ${label}`
    await dialog.locator('input[name=title]').fill(title)
    const createdResponse = page.waitForResponse(response => isTripApi(response) && response.request().method() === 'POST')
    await click('Tạo chuyến đi', dialog)
    const created = await createdResponse
    assert.equal(created.status(), 201, (await created.text()).slice(0, 200))
    const initial = (await created.json()).trip
    await page.locator('.work-area').waitFor()

    await nav('people')
    await click('Thêm thành viên')
    await dialog.locator('input[name=name]').fill('Người thử nghiệm')
    const withPerson = await save('Thêm thành viên')
    assert.equal(withPerson.revision, initial.revision + 1)
    assert.equal(withPerson.people[0].name, 'Người thử nghiệm')

    await nav('itinerary')
    await page.screenshot({ animations: 'disabled', path: join(evidence, `${label}-itinerary.png`) })
    await nav('expenses')
    await click('Thêm khoản chi')
    await dialog.locator('input[name=name]').fill('Bữa ăn kiểm thử')
    await dialog.locator('input[name=amount]').fill('125000')
    const payer = dialog.locator('select[name=payerId], select[name=payer]')
    if (await payer.count()) await payer.selectOption({ label: 'Người thử nghiệm' })
    else await dialog.locator('input[name=payer]').fill('Người thử nghiệm')
    await dialog.locator('input[name=time]').fill('14:35')
    const withExpense = await save('Thêm khoản chi')
    assert.equal(withExpense.revision, withPerson.revision + 1)
    assert.equal(withExpense.expenses[0].amount, 125000)
    assert.equal(withExpense.expenses[0].time, '14:35')

    await click('Đóng góp & quyết toán')
    assert.equal(await page.getByRole('button', { name: 'Đóng góp & quyết toán', exact: true }).getAttribute('aria-pressed'), 'true')
    await page.screenshot({ animations: 'disabled', path: join(evidence, `${label}-settlement.png`) })
    const primary = page.getByRole('button', { name: 'Thêm đóng góp', exact: true }).first()
    const secondary = page.getByRole('button', { name: 'Chia tiền cuối chuyến', exact: true }).first()
    const [a, b] = await Promise.all([primary.boundingBox(), secondary.boundingBox()])
    assert.ok(a && b && Math.abs(a.y - b.y) <= 2, 'Settlement actions must sit on the same row')
    if (mobile) {
      const tabs = await page.locator('.sections-bar').boundingBox()
      assert.ok(a.y + a.height <= tabs.y && b.y + b.height <= tabs.y, 'Mobile actions must not cover tabs')
      assert.ok(a.height >= 44 && b.height >= 44, 'Mobile actions must have at least 44px targets')
    }
    await primary.click()
    await dialog.locator('select[name=personId]').selectOption({ label: 'Người thử nghiệm' })
    await dialog.locator('input[name=amount]').fill('200000')
    const withContribution = await save('Thêm đóng góp')
    assert.equal(withContribution.fund.initial, 200000)

    const restored = page.waitForResponse(response => isTripApi(response) && new URL(response.url()).pathname.endsWith(initial.id) && response.request().method() === 'GET' && response.ok())
    await page.reload()
    const saved = (await (await restored).json()).trip
    assert.equal(saved.expenses[0].name, 'Bữa ăn kiểm thử')
    assert.equal(saved.fund.initial, 200000)
    assert.equal(saved.revision, withContribution.revision)
    await nav('expenses')
    await click('Khoản chi')
    await page.getByText('Bữa ăn kiểm thử', { exact: true }).first().waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    assert.deepEqual(errors, [])
    console.log(`${label} ${width}×${height}: created trip, added member, saved expense and contribution, reloaded persisted data; ${JSON.stringify(completedCalls)}`)
    await context.close()
  }
} finally {
  await browser.close()
}
