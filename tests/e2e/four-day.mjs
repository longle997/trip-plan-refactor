import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { exerciseTripActions } from './trip-actions.mjs'

const base = new URL(process.env.TRIPPLAN_TEST_BASE || 'http://127.0.0.1:5173')
assert.equal(base.hostname, '127.0.0.1', 'Use a disposable local app only')
const playwrightPath = process.env.TRIPPLAN_PLAYWRIGHT_PATH ||
  new URL('./node_modules/playwright/index.mjs', import.meta.url).pathname
const { chromium } = await import(pathToFileURL(playwrightPath))
const evidence = process.env.TRIPPLAN_EVIDENCE || 'test-results'
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  headless: true,
})

const tripsPath = '/api/trips'
const from = '2027-02-12'
const to = '2027-02-15'
const activities = [
  ['Morning at Xuan Huong Lake', '07:45', 'Xuan Huong Lake', 'Meet at the lakeside entrance'],
  ['Datanla waterfall visit', '13:15', 'Datanla', 'Bring a light raincoat'],
  ['Coffee on the hillside', '09:20', 'Ward 10', 'Book a table for six'],
  ['Bus home', '16:00', 'Dalat coach station', 'Arrive 30 minutes early'],
]
const profiles = [
  { name: 'desktop', viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
]
const summaries = []
const mismatches = []
try {
  for (const { name, ...profile } of profiles) {
    const context = await browser.newContext({ ...profile, locale: 'en-US', timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce' })
    try {
      const page = await context.newPage()
      page.setDefaultTimeout(10000)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      const title = 'Four days in Đà Lạt · ' + name
      const button = (label, scope = page) => scope.getByRole('button', { name: label, exact: true }).first()
      const label = (name, scope = page) => scope.getByLabel(name, { exact: true }).first()
      const modal = page.getByRole('dialog')
      const shot = async (state) => {
        await page.evaluate(() => document.fonts.ready)
        const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: innerWidth }))
        assert.ok(width.scroll <= width.view, 'Unexpected page-width overflow in ' + state)
        await page.screenshot({ path: join(evidence, name + '-' + state + '.png'), animations: 'disabled' })
      }
      const wait = (method, pattern) => page.waitForResponse(r =>
        r.request().method() === method && pattern.test(new URL(r.url()).pathname))
      const verify = async (response, expected) => {
        const r = await response
        if (r.status() !== expected) {
          assert.equal(r.status(), expected, (await r.text().catch(() => '')).slice(0, 400))
        }
        return r.json()
      }
      const fillActivity = async ([title, time, location, notes]) => {
        await modal.locator('#activity-title').fill(title)
        await modal.locator('#activity-time').fill(time)
        await modal.locator('#activity-location').fill(location)
        await modal.locator('#activity-notes').fill(notes)
      }

      async function signIn(target) {
        await target.goto(base.href)
        const session = target.waitForResponse(r => r.request().method()==='POST' && new URL(r.url()).pathname==='/api/session')
        await button('Sign in',target).click()
        const response = await session
        assert.equal(response.status(),200)
        await button('Create trip',target).waitFor()
      }

      await signIn(page)
      assert.match(await page.title(), /TripPlan/i)
      assert.ok(Array.isArray(await verify(page.request.get(new URL(tripsPath,base).href), 200)))
      await button('Create trip').click()
      await label('Trip name', modal).fill(title)
      await label('Start date', modal).fill(from)
      await label('End date', modal).fill(to)
      const created = wait('POST', /^\/api\/trips$/)
      await button('Create trip', modal).click()
      assert.equal((await created).status(), 201)
      await page.waitForURL(url => /^\/trips\/[^/]+$/.test(url.pathname))
      const initial = await verify(page.request.get(new URL('/api' + new URL(page.url()).pathname, base).href), 200)
      assert.equal(initial.title, title)
      assert.equal(initial.days.length, 4)
      assert.deepEqual(initial.days.map(d => d.date), ['2027-02-12', '2027-02-13', '2027-02-14', '2027-02-15'])
      const dayNavigation = page.getByRole('group', { name: 'Itinerary days', exact: true })
      await dayNavigation.waitFor()
      const navigationHeight = Math.round((await dayNavigation.boundingBox()).height)
      const surfaceOutline = await page.locator('#itinerary').evaluate(node => getComputedStyle(node).borderTopColor)
      const compact = navigationHeight === 56
      const lightBorder = surfaceOutline === 'rgb(201, 212, 204)'
      if (!compact || !lightBorder) mismatches.push({ name, navigationHeight, surfaceOutline })
      if (profile.isMobile) {
        const strip = dayNavigation.locator('[data-day-strip]')
        const box = await strip.boundingBox()
        assert.ok(box)
        assert.ok(await strip.evaluate(node => node.scrollWidth > node.clientWidth && getComputedStyle(node).flexWrap === 'nowrap'))
        const cdp = await context.newCDPSession(page)
        const x = Math.round(box.x + box.width - 12)
        const y = Math.round(box.y + box.height / 2)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        for (let i = 1; i <= 8; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 18 * i, y }] })
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await page.waitForFunction(() => document.querySelector('[data-day-strip]').scrollLeft > 20)
        await cdp.detach()
      } else {
        assert.equal(await button('Previous day').isDisabled(), true)
        assert.equal(await button('Next day').isEnabled(), true)
        assert.equal(await button('Day 2').count(), 0)
      }
      for (const [i, values] of activities.entries()) {
        if (profile.isMobile) await button('Day ' + (i + 1)).tap()
        else if (i > 0) await button('Next day').click()
        await button('Add activity').click()
        await fillActivity(values)
        const added = wait('POST', /\/days\/\d{4}-\d{2}-\d{2}\/activities$/)
        await button('Add activity', modal).click()
        const saved = await verify(added, 201)
        assert.equal(saved.title, values[0])
        assert.equal(saved.location, values[2])
        await modal.waitFor({ state: 'hidden' })
        await page.getByText(values[0], { exact: true }).first().waitFor()
        await shot('day-' + (i + 1))
      }

      if (!profile.isMobile) {
        assert.equal(await button('Next day').isDisabled(), true)
        await button('Previous day').click()
        await page.getByText(activities[2][0], { exact: true }).first().waitFor()
        await button('Next day').click()
        await page.setViewportSize({ width: 390, height: 844 })
        await button('Day 4').waitFor()
        await page.waitForFunction(() => {
          const strip = document.querySelector('[data-day-strip]')
          const active = strip?.querySelector('[aria-pressed="true"]')
          if (!active) return false
          const option = active.getBoundingClientRect()
          const viewport = strip.getBoundingClientRect()
          return option.left >= viewport.left - 1 && option.right <= viewport.right + 1
        }, null, { timeout: 3500 })
        await page.setViewportSize(profile.viewport)
      } else {
        assert.equal(await button('Day 4').getAttribute('aria-pressed'), 'true')
        const spokenDate = await button('Day 4').evaluate(node =>
          document.getElementById(node.getAttribute('aria-describedby'))?.textContent)
        assert.equal(spokenDate, '15/02/2027')
        await page.waitForFunction(() => {
          const strip = document.querySelector('[data-day-strip]')
          const selected = strip.querySelector('[aria-pressed="true"]')
          return selected.getBoundingClientRect().right <= strip.getBoundingClientRect().right + 1
        })
      }
      const editingTrigger = () => page.getByRole('button', { name: /^Actions: / }).first()
      const editVisibleActivity = async () => {
        if (profile.isMobile) await editingTrigger().click()
        await button('Edit activity').click()
      }
      await editVisibleActivity()
      await modal.locator('#activity-notes').fill('Arrive 45 minutes early')
      const updated = wait('PUT', /\/activities\/[^/]+$/)
      await button('Save activity', modal).click()
      assert.equal((await verify(updated, 200)).notes, 'Arrive 45 minutes early')
      await modal.waitFor({ state: 'hidden' })
      await page.waitForFunction(mobile => {
        const name = document.activeElement?.getAttribute('aria-label')
        return mobile ? name?.startsWith('Actions: ') : name === 'Edit activity'
      }, profile.isMobile, { timeout: 3500 })
      const restored = wait('GET', new RegExp('^' + tripsPath + '/' + initial.id + '$'))
      await page.reload()
      const persisted = await verify(restored, 200)
      assert.deepEqual(persisted.days.map(d => d.activities[0]?.title), activities.map(row => row[0]))
      assert.equal(persisted.days[3].activities[0].notes, 'Arrive 45 minutes early')
      await button('All days').click()
      for (const [expected] of activities) await page.getByText(expected, { exact: true }).first().waitFor()
      await shot('persisted-four-days')

      // A second request saves after the form opens. The stale browser edit
      // must not overwrite it or dismiss the editor and lose the user's draft.
      await editVisibleActivity()
      await modal.locator('#activity-notes').fill('Unsaved conflicting note')
      const firstDay = persisted.days[0]
      const row = firstDay.activities[0]
      const activityUrl = new URL(tripsPath + '/' + initial.id + '/days/' + firstDay.date +
        '/activities/' + row.id, base).href
      const latestFields = { title: row.title, time: row.time, location: row.location, notes: row.notes }
      const peer = await page.request.put(activityUrl, {
        data: { ...latestFields, expectedRevision: persisted.revision },
      })
      assert.equal(peer.status(), 200, await peer.text())
      const stale = wait('PUT', /\/activities\/[^/]+$/)
      await button('Save activity', modal).click()
      assert.equal((await stale).status(), 409)
      await modal.getByRole('alert').filter({ hasText: 'The itinerary changed' }).waitFor()
      assert.equal(await modal.locator('#activity-notes').inputValue(), 'Unsaved conflicting note')
      assert.equal(await button('Save activity', modal).isDisabled(), true)
      await shot('stale-edit-blocked')
      await button('Cancel', modal).click()
      await page.reload()
      await button('All days').click()
      for (const [expected] of activities) await page.getByText(expected, { exact: true }).first().waitFor()
      if (!profile.isMobile) {
        await button('Choose first day').click()
        await page.getByText(activities[0][0], { exact: true }).first().waitFor()
        assert.equal(await page.getByText(activities[1][0], { exact: true }).count(), 0)
      }

      await page.getByRole('combobox', {name:'Language', exact:true}).selectOption({ label: 'Tiếng Việt' })
      await page.waitForFunction(() => document.documentElement.lang === 'vi')
      await page.reload()
      await page.waitForFunction(() => document.documentElement.lang === 'vi')
      await page.getByRole('heading', { name: 'Kế hoạch từng ngày', exact: true }).waitFor()
      await shot('vietnamese')
      assert.deepEqual(errors, [], 'Browser JS errors')

      const second = await browser.newContext({ ...profile, locale: 'en-US' })
      try {
        const fresh = await second.newPage()
        await signIn(fresh)
        await fresh.getByText(title, { exact: true }).first().click()
        await fresh.getByRole('button', { name: 'All days', exact: true }).click()
        for (const [activity] of activities) await fresh.getByText(activity, { exact: true }).first().waitFor()
        await fresh.getByText('Arrive 45 minutes early', { exact: true }).first().waitFor()

        const privatePage = await second.newPage()
        privatePage.setDefaultTimeout(10000)
        privatePage.on('pageerror', error => errors.push(error.message))
        await privatePage.addInitScript(() => Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() { throw new DOMException('Storage is unavailable', 'SecurityError') },
        }))
        await privatePage.goto(base.href)
        const privateToggle = privatePage.getByRole('combobox', { name: 'Language', exact: true })
        await privateToggle.selectOption({ label: 'Tiếng Việt' })
        await privatePage.waitForFunction(() => document.documentElement.lang === 'vi')
        await privatePage.getByText(title, { exact: true }).first().waitFor()
      } finally {
        await second.close()
      }
      assert.deepEqual(errors, [], 'Browser errors including storage-disabled context')
      await page.getByRole('combobox').first().selectOption({label:'English'})
      await page.waitForFunction(() => document.documentElement.lang === 'en')
      const tripActions = await exerciseTripActions({page,browser,profile,name,base,id:initial.id,evidence,shot,wait,verify})
      assert.deepEqual(errors, [], 'Browser errors during trip actions')
      const note = { name, ...profile.viewport, navigationHeight, surfaceOutline, persistedDays: 4, createdActivities: 4, updatedActivities: 1, vietnamesePersists: true, newBrowserReopensTrip: true, editorFocusRestored: true, languageWorksWithoutStorage: true, ...tripActions }
      summaries.push(note)
      console.log(JSON.stringify(note))
    } finally {
      await context.close()
    }
  }
  assert.deepEqual(mismatches, [], 'Day controls must match the 56 px production reference and use its light outline')
} finally {
  await writeFile(join(evidence, 'results.json'), JSON.stringify(summaries, null, 2) + '\n')
  await browser.close()
}
