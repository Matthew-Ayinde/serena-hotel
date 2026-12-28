// Run after scripts/smoke.mjs against a local test database.
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const baseURL = process.env.BASE || 'http://127.0.0.1:3217'
assert.match(baseURL, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/)
const browser = await chromium.launchPersistentContext('', {
  channel: 'chrome', baseURL, args: ['--app=' + baseURL + '/staff/login'],
})
try {
  const page = browser.pages()[0] || await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const dialog = page.getByRole('dialog', { name: 'Search' })
  const input = dialog.getByRole('textbox')
  const open = async () => {
    await page.keyboard.press('Control+k')
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('')
  }
  const visit = async (query, path) => {
    await open()
    await input.fill(query)
    await input.press('Enter')
    await page.waitForURL(baseURL + path)
    await expect(dialog).toBeHidden()
    console.log('Opened', path)
  }
  if (!page.url().startsWith(baseURL)) await page.goto('/staff/login', { timeout: 90000 })
  await page.getByText('Online', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Go to page/ }).click()
  await expect(input).toBeFocused()
  await input.fill('//example.org')
  await expect(dialog.getByText(/Nothing matches/)).toBeVisible()
  await input.press('Escape')
  await expect(dialog).toBeHidden()
  console.log('Button, invalid path and Escape passed')
  await open()
  await input.press('ArrowDown')
  await input.press('Enter')
  await page.waitForURL(baseURL + '/rooms')
  console.log('Arrow navigation passed')
  await visit('Contact', '/contact')
  await visit('/staff/login', '/staff/login')
  await open()
  await input.fill('/staff/dashboard')
  await input.press('Enter')
  await page.waitForURL('**/staff/login?next=*')
  console.log('Signed-out redirect passed')
  const post = async (url, data) => (await page.request.post(url, { data })).json()
  const login = await post('/api/auth/login', {
    email: process.env.ADMIN_EMAIL || 'gm@serenahotelandsuites.ng',
    password: process.env.TEST_PASSWORD || 'Serena2026!smoke',
  })
  assert(login.devCode)
  assert((await post('/api/auth/verify', { challenge: login.challenge, code: login.devCode })).ok)
  await page.goto('/staff/dashboard')
  await page.locator('h1:visible').first().waitFor()
  await visit('Reservations', '/staff/reservations')
  await visit('/staff/account', '/staff/account')
  await visit('/rooms', '/rooms')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
