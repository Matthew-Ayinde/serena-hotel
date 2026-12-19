// Responsive review: screenshots every page at phone, tablet and desktop widths and reports horizontal overflow.
// Usage: BASE=http://localhost:3100 OUT=./screens ADMIN_PASSWORD=... node scripts/screens.mjs
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const BASE = process.env.BASE || 'http://localhost:3000'
const OUT = process.env.OUT || './screens'
const ONLY = process.env.ONLY?.split(',')
mkdirSync(OUT, { recursive: true })

const PUBLIC = ['/', '/rooms', '/rooms/cls', '/rooms/exs', '/services', '/about', '/contact', '/policies', '/book', '/manage', '/staff/login']
const STAFF = ['dashboard', 'front-desk', 'reservations', 'guests', 'housekeeping', 'maintenance', 'pos', 'services', 'inventory', 'accounting', 'reports', 'rates', 'events', 'channels', 'hr', 'audit', 'settings', 'account']
const WIDTHS = (process.env.WIDTHS || '360,768,1440').split(',').map(Number)

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const problems = []

async function signIn(context) {
  const api = context.request
  const r = await (await api.post(`${BASE}/api/auth/login`, { data: { email: process.env.ADMIN_EMAIL || 'gm@serenahotelandsuites.ng', password: process.env.ADMIN_PASSWORD || 'Serena2026!smoke' } })).json()
  if (r.step === 'code') await api.post(`${BASE}/api/auth/verify`, { data: { challenge: r.challenge, code: r.devCode } })
}

async function shoot(page, path, width, name) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => undefined)
  await page.waitForTimeout(path.startsWith('/staff') ? 1200 : 500)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (overflow > 1) problems.push(`${path} @${width}px overflows by ${overflow}px`)
  await page.screenshot({ path: `${OUT}/${name}-${width}.png`, fullPage: false })
}

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 780 : 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(`JS error on ${page.url()}: ${e.message}`))
  for (const p of PUBLIC) if (!ONLY || ONLY.includes(p)) await shoot(page, p, width, p === '/' ? 'home' : p.slice(1).replace(/\//g, '_'))
  await signIn(context)
  for (const s of STAFF) if (!ONLY || ONLY.includes(s)) await shoot(page, `/staff/${s}`, width, `staff_${s}`)
  await context.close()
}
await browser.close()
console.log(problems.length ? problems.join('\n') : 'No horizontal overflow or page errors.')
