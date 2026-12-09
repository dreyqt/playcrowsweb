// Run against a local preview. Remote requests are blocked.
const { chromium, expect } = require(process.env.PLAYWRIGHT_MODULE_PATH || '@playwright/test')
const base = process.env.RESEARCH_TEST_URL || 'http://127.0.0.1:4176'

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' })
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin
      ? route.continue() : route.abort())
    const page = await context.newPage()
    await page.goto(base + '/research')
    await expect(page).toHaveURL(base + '/')
    await expect(page.getByRole('heading', { name: 'Choose your shop' })).toBeVisible()
    await expect(page.locator('form')).toHaveCount(0)
    await page.goto(base + '/admin/research')
    await expect(page.getByRole('heading', { name: 'Research review' })).toBeVisible()
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible()
    console.log('PASS retired Research URL and private archive login')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
