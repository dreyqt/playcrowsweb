const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawn } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const base = 'http://127.0.0.1:8473'
const api = 'https://v3-welcome-qa.invalid'
const receipt = { name: 'mock.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nTest receipt\n%%EOF') }

async function run() {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '8473', '--strictPort'], {
    cwd: root, windowsHide: true, stdio: 'ignore', env: {
      ...process.env, VITE_SUPABASE_URL: api, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock_only', VITE_PAYPAL_CLIENT_ID_V3: '',
    },
  })
  let browser
  try {
    const deadline = Date.now() + 20_000
    for (;;) {
      try { if ((await fetch(base)).ok) break } catch {}
      assert.ok(Date.now() < deadline, 'Local preview started')
      await new Promise(resolve => setTimeout(resolve, 200))
    }
    browser = await chromium.launch({ channel: 'msedge', headless: true })
    const context = await browser.newContext({ viewport: { width: 390, height: 900 } })
    await context.addInitScript(() => localStorage.setItem('playcrows-language', 'en'))
    const page = await context.newPage()
    const errors = [], submissions = []
    page.on('pageerror', e => errors.push(e.message))
    await page.clock.setFixedTime(new Date('2026-12-09T15:59:59Z'))
    await context.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin === base) return route.continue()
      const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
      if (url.origin === api) {
        if (url.pathname.endsWith('/rpc/get_mount_preorder_campaign')) return json({ active: false, starts_at: null })
        if (url.pathname.endsWith('/rest/v1/events')) {
          assert.equal(url.searchParams.get('server'), 'eq.v3')
          return json([])
        }
        if (url.pathname.endsWith('/functions/v1/paypal-checkout')) {
          assert.equal(request.postDataJSON().action, 'check-v3-package-eligibility')
          return json({ eligible: true })
        }
        if (url.pathname.endsWith('/functions/v1/submit-donation')) {
          submissions.push(request.postDataBuffer().toString('utf8'))
          return json({ success: true, donation: { id: 'local', referenceCode: 'LOCAL-V3-WELCOME', createdAt: '2026-12-09T00:00:00Z', status: 'pending' } })
        }
      }
      errors.push('Unexpected request ' + request.url())
      return route.abort()
    })
    await page.goto(base)
    await expect(page.getByRole('heading', { name: 'Choose your shop' })).toBeVisible()
    await expect(page.locator('article.gift-package-card')).toHaveCount(0)
    await expect(page.locator('main a[href="/?server=v1"]')).toBeVisible()
    await page.locator('main a[href="/?server=v3"]').click()
    await expect(page.getByText(/10% off all packs with V3WELCOME10/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Events', exact: true })).toHaveAttribute('href', '/events?server=v3')
    await expect(page.getByRole('link', { name: /Research|Gunner Beta/ })).toHaveCount(0)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const pack = page.locator('article.gift-package-card').filter({ has: page.getByRole('heading', { name: 'Additional Progression Support' }) })
    await expect(pack).toContainText('$200')
    await pack.getByRole('button', { name: /Select Additional Progression Support/ }).click()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByPlaceholder('Enter your Login ID').fill('qa-coupon')
    await page.getByPlaceholder('Enter your in-game character name').fill('QA Gunner')
    await page.getByRole('button', { name: 'Continue to Payment' }).click()
    await page.getByRole('button', { name: /^GCash/ }).click()
    await expect(page.getByText('$200', { exact: true })).toBeVisible()
    await expect(page.getByText('$180', { exact: true })).toHaveCount(0)
    await page.getByPlaceholder('Enter redeem code').fill('v3welcome10')
    await page.getByRole('button', { name: 'Apply Code' }).click()
    await expect(page.getByText('$180', { exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Continue to Receipt' }).click()
    await page.locator('#payment-receipt').setInputFiles(receipt)
    await page.getByRole('button', { name: /Review/i }).click()
    await expect(page.getByRole('heading', { name: 'Review Your Submission' })).toBeVisible()
    await expect(page.getByText('$180', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Submit Donation Form', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Donation Form Submitted', exact: true })).toBeVisible()
    assert.equal(submissions.length, 1)
    assert.match(submissions[0], /name="promoCode"\r\n\r\nV3WELCOME10/)
    assert.match(submissions[0], /name="amount"\r\n\r\n200/)
    await page.clock.setFixedTime(new Date('2026-12-09T16:00:00Z'))
    await page.goto(base + '/?server=v3')
    await expect(page.getByText(/10% off all packs/)).toHaveCount(0)
    await page.goto(base + '/v3-beta-claim')
    await expect(page).toHaveURL(base + '/events?server=v3')
    await expect(page.getByRole('heading', { name: 'Event Center' })).toBeVisible()
    await expect(page.getByText('No published events are available yet.')).toBeVisible()
    await expect(page.locator('form')).toHaveCount(0)
    await page.goto(base + '/research')
    await expect(page).toHaveURL(base + '/')
    await expect(page.getByRole('heading', { name: 'Choose your shop' })).toBeVisible()
    await page.goto(base + '/admin/v3-beta-claims')
    await expect(page.getByRole('heading', { name: 'V3 Beta Claim Archive' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
    assert.deepEqual(errors, [])
    console.log('PASS chooser, retired routes, V3 Events, coupon-only checkout and exact expiry')
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })

