// Run after scripts/smoke.mjs and scripts/bar-e2e.mjs on a local test server with simulated email.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const baseURL = process.env.BASE || 'http://127.0.0.1:3217'
assert.match(baseURL, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/)
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  const post = async (path, data) => (await context.request.post(path, { data })).json()
  const email = 'musa.ibrahim@serenahotelandsuites.ng'
  const current = process.env.SEED_STAFF_PASSWORD || 'Welcome!2026'
  const next = 'TestOnly!2026Bar'
  let login = await post('/api/auth/login', { email, password: next })
  if (!login.ok) login = await post('/api/auth/login', { email, password: current })
  assert(login.ok, login.error)
  const auth = login.devCode ? await post('/api/auth/verify', { challenge: login.challenge, code: login.devCode }) : login
  assert(auth.ok)
  if (auth.mustChangePassword) assert((await post('/api/auth/password', { current, next })).ok)
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const button = name => page.getByRole('button', { name, exact: true })
  const dismissTour = page.getByRole('button', { name: 'Not now', exact: true })
  await page.addLocatorHandler(dismissTour, () => dismissTour.evaluate(button => button.click()))
  await page.goto('/staff/pos')
  for (const outlet of ['Inside bar', 'Outside bar']) {
    await button(outlet).click()
    const drink = page.getByRole('button', { name: /QA water/ }).first()
    await drink.click()
    await drink.click()
    await button('Less').click()
    await button('More').click()
    await button('Send order').click()
    await button('Void check').waitFor()
    await button('Less').click()
    const dialog = page.getByRole('dialog')
    const pin = dialog.locator('input[type=password]')
    const confirm = dialog.getByRole('button', { name: 'Cancel one item', exact: true })
    assert(await confirm.isDisabled())
    await pin.fill('1111')
    await confirm.click()
    await dialog.getByText(/valid PIN/).waitFor()
    await pin.fill('2580')
    await confirm.click()
    await dialog.waitFor({ state: 'hidden' })
    await page.getByText(/Subtotal.*1 item/).first().waitFor()
    await button('Less').click()
    const voidButton = dialog.getByRole('button', { name: 'Void check', exact: true })
    assert(await voidButton.isDisabled())
    await pin.fill('2580')
    await voidButton.click()
    await page.getByText('No items yet', { exact: true }).waitFor()
    console.log(outlet, 'cashier approval required, incorrect PIN refused, partial and full cancellation approved')
  }
} finally {
  await browser.close()
}
