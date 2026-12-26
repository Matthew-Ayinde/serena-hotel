import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const baseURL = process.env.BASE || 'http://127.0.0.1:3219'
assert.match(baseURL, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/)
const browser = await chromium.launchPersistentContext('', {
  channel: process.env.BROWSER_CHANNEL || 'chrome', baseURL, viewport: { width: 360, height: 760 },
})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  await page.goto('/staff/login')
  const install = page.getByRole('button', { name: 'Install App' })
  await install.waitFor()
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json())
  assert.equal(manifest.start_url, '/staff/login')
  assert.equal(manifest.display, 'standalone')
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  const chrome = await page.context().newCDPSession(page)
  assert.deepEqual((await chrome.send('Page.getInstallabilityErrors')).installabilityErrors, [])
  console.log('Chrome installability verified')
  const version = await (await page.request.get('/app-version')).json()
  assert.equal(await page.evaluate(() => new URL(navigator.serviceWorker.controller.scriptURL).searchParams.get('v')), version)
  console.log('Manifest and active worker verified')
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = async () => {
      document.body.dataset.prompted = 'yes'
      return { outcome: 'dismissed' }
    }
    window.dispatchEvent(event)
  })
  await install.click()
  assert.equal(await page.locator('body').getAttribute('data-prompted'), 'yes')
  await install.click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await install.waitFor({ state: 'hidden' })
  console.log('Simulated install events and manual instructions verified')
  await page.route('**/app-version', route => route.fulfill({ json: 'testrelease' }))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.getByText(/Update available/).waitFor()
  // Capture the controller before hydration registers the local build again.
  await page.addInitScript(() => {
    window.initialWorker = navigator.serviceWorker.controller?.scriptURL
  })
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Reload', exact: true }).click(),
  ])
  await install.waitFor()
  assert.match(await page.evaluate(() => window.initialWorker), /v=testrelease$/)
  console.log('Update activation and reload verified')
  await page.getByRole('button', { name: 'Later', exact: true }).click()
  await page.getByText(/Update available/).waitFor({ state: 'hidden' })
  await page.context().setOffline(true)
  await page.getByText(/Reconnect to sign in/).waitFor()
  await page.reload()
  await page.getByRole('heading', { name: /offline/i }).waitFor()
  await page.context().setOffline(false)
  await page.getByText('Try again').click()
  await install.waitFor()
  console.log('Update, offline fallback and recovery verified')
} finally {
  await browser.close()
}

