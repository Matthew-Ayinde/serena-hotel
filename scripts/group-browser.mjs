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
  const action = (type, payload) => post('/api/staff/action', { type, payload })
  const sync = async () => (await (await context.request.get('/api/staff/sync?since=0')).json()).data
  await page.goto('/staff/reservations', { timeout: 120000, waitUntil: 'domcontentloaded' })
  console.log('Opened reservations')
  await button('Group block').click({ timeout: 90000 })
  const submit = button('Block rooms')
  const count = page.getByLabel(/^Rooms \(/)
  const type = i => page.getByLabel('Guest ' + i + ' room type', { exact: true })
  const rate = i => page.getByLabel('Guest ' + i + ' nightly rate', { exact: true })
  const name = 'QA ' + Date.now()
  assert(await submit.isDisabled())
  await page.getByLabel('Group name').fill(name)
  await page.getByLabel('Contact person').fill('Team Contact')
  const arrival = page.getByLabel('Check-in', { exact: true })
  const original = await arrival.inputValue()
  await arrival.fill('')
  assert.equal(await arrival.inputValue(), original)
  await arrival.fill(original)
  const departure = page.getByLabel('Check-out', { exact: true })
  const end = await departure.inputValue()
  await departure.fill(original)
  assert(await submit.isDisabled())
  await departure.fill(end)
  for (const n of [1, 61, 60, 2, 3]) {
    await count.fill(String(n))
    assert.equal(await submit.isEnabled(), n >= 2 && n <= 60)
    assert.equal(await page.getByPlaceholder('Full name', { exact: true }).count(), n >= 2 && n <= 60 ? n : 0)
  }
  const expected = []
  for (let i = 1; i <= 3; i++) {
    await page.getByPlaceholder('Full name', { exact: true }).nth(i - 1).fill(['Ada One', 'Ben Two', ''][i - 1])
    const [typeId] = await type(i).selectOption({ index: i - 1 })
    expected.push({ typeId, rate: Number(await rate(i).inputValue()) })
  }
  assert.equal(new Set(expected.map(r => r.typeId)).size, 3)
  await rate(2).fill('0')
  assert(await submit.isDisabled())
  await rate(2).fill('41000')
  expected[1].rate = 41000
  await count.fill('2')
  await count.fill('3')
  assert.equal(await type(3).inputValue(), expected[2].typeId)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForTimeout(500)
    await rate(3).scrollIntoViewIfNeeded()
    for (const field of [type(3), rate(3), submit]) {
      await field.scrollIntoViewIfNeeded()
      const box = await field.boundingBox()
      assert(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && Math.floor(box.y + box.height) <= 800, JSON.stringify(box))
    }
    const total = await page.getByText(/Group total per night/).innerText()
    assert(total.includes(expected.reduce((s, r) => s + r.rate, 0).toLocaleString('en-US')), total)
    console.log('Layout and total passed', width)
  }
  const pending = page.waitForResponse(r => r.url().endsWith('/api/staff/action') && r.request().postDataJSON().type === 'group.create')
  await submit.click()
  const result = await (await pending).json()
  assert(result.ok, result.error)
  await submit.waitFor({ state: 'hidden' })
  const state = await sync()
  const reservations = state.reservations.filter(r => r.notes?.includes(name))
  assert.equal(reservations.length, 3)
  const id = reservations[0].groupId
  assert(id)
  for (const [i, room] of expected.entries()) {
    const r = reservations.find(r => r.typeId === room.typeId)
    assert.equal(r.groupId, id)
    assert.equal(r.rate, room.rate)
    assert.equal(r.roomId, null)
    assert.equal(state.guests.find(g => g.id === r.guestId).firstName, ['Ada', 'Ben', 'Team'][i])
  }
  console.log('Saved guest, group, room type and rate passed')
  const payload = (await pending).request().postDataJSON().payload
  const excessive = { ...payload, name: name + ' overflow', allocations: [expected[0], ...Array(59).fill(expected[1])] }
  const rejected = await action('group.create', excessive)
  assert(!rejected.ok && /free for those dates/.test(rejected.error), rejected.error)
  assert(!(await sync()).reservations.some(r => r.notes?.includes(excessive.name)))
  assert((await action('group.release', { id })).ok)
  const after = (await sync()).reservations.filter(r => r.groupId === id)
  assert.equal(after.filter(r => r.status === 'confirmed').length, 2)
  assert.equal(after.find(r => r.typeId === expected[2].typeId).status, 'cancelled')
  console.log('Availability rollback and release passed')
  const next = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10)
  const checkIn = next(original, 40)
  const inventory = state.rooms.filter(r => r.typeId === expected[0].typeId && r.active !== false && r.hk !== 'ooo').length
  assert(inventory > 0)
  const block = { ...payload, checkIn, checkOut: next(checkIn, 2), allocations: [...Array(inventory).fill(expected[0]), expected[1]] }
  const race = await Promise.all([block, { ...block, allocations: [...block.allocations].reverse() }].map(p => action('group.create', p)))
  assert.equal(race.filter(r => r.ok).length, 1, JSON.stringify(race.map(r => r.error)))
  const saved = (await sync()).reservations.filter(r => r.checkIn === checkIn && r.notes?.includes(name))
  assert.equal(saved.length, inventory + 1)
  assert.equal(new Set(saved.map(r => r.groupId)).size, 1)
  console.log('Concurrent mixed blocks cannot oversell')
  assert.deepEqual([...errors], [])
} finally {
  await browser.close()
}





