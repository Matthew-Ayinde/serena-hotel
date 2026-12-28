// Run after scripts/smoke.mjs on a local test server with simulated email.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const baseURL = process.env.BASE || 'http://127.0.0.1:3217'
assert.match(baseURL, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/)
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  const post = async (path, data) => (await context.request.post(path, { data })).json()
  const login = await post('/api/auth/login', {
    email: process.env.ADMIN_EMAIL || 'gm@serenahotelandsuites.ng',
    password: process.env.TEST_PASSWORD || 'Serena2026!smoke',
  })
  assert(login.devCode, 'Expected the local smoke-test manager and simulated email')
  assert((await post('/api/auth/verify', { challenge: login.challenge, code: login.devCode })).ok)
  const page = await context.newPage()
  const errors = new Set()
  page.on('pageerror', e => errors.add(e.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.add(msg.text().slice(0, 220))
  })
  page.on('response', r => {
    if (r.status() >= 500) errors.add(r.status() + ' ' + new URL(r.url()).pathname)
  })
  const button = name => page.getByRole('button', { name, exact: true })
  const visit = async path => {
    await page.goto('/staff/' + path, { timeout: 90000 })
    await page.locator('h1:visible').first().waitFor()
    await page.waitForTimeout(450)
    assert.equal(new URL(page.url()).pathname, '/staff/' + path)
    assert.equal(await page.getByText('This screen hit a problem').count(), 0)
    console.log('Opened', path)
  }
  await visit('pos')
  await page.getByRole('button', { name: /Chapman/ }).first().click()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await button('Inside bar').click()
    assert.equal(await page.getByRole('button', { name: /Chapman/ }).count(), 0)
    await page.getByText('No items yet', { exact: true }).waitFor()
    await button('Manage inside bar').click()
    await page.getByRole('tab', { name: /^Bar stock/ }).click()
    await button('Add stock item').waitFor()
    assert.equal(await page.getByText('Star lager 60cl', { exact: true }).count(), 0)
    await button('Back to till').click()
    await button('Outside bar').click()
    await page.getByRole('button', { name: /Chapman/ }).first().click()
    await button('Manage outside bar').click()
    await button('Add item').click()
    await button('Cancel').click()
    await page.getByRole('tab', { name: /^Bar stock/ }).click()
    await page.getByText('Star lager 60cl', { exact: true }).first().waitFor()
    await button('Add stock item').click()
    await button('Cancel').click()
    await button('Back to till').click()
    await page.getByText(/Subtotal.*1 item/).first().waitFor()
    await button('Clear').click()
    await button('Restaurant').click()
    await page.getByText(/Subtotal.*1 item/).first().waitFor()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Horizontal overflow')
    console.log('Bar round trip with draft preserved', width)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const path of process.argv.slice(2)) await visit(path)
  assert.deepEqual([...errors], [])
} finally {
  await browser.close()
}
