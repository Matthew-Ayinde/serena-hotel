// Creates test stock, sales and room charges. Run after scripts/smoke.mjs on a local test server with simulated email.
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
  const act = (type, payload) => post('/api/staff/action', { type, payload })
  const ok = async promise => {
    const result = await promise
    assert(result.ok, result.error)
    return result
  }
  const get = async path => ok((await context.request.get('/api/staff/' + path)).json())
  const stock = async inside => (await get('query?type=barStock&bar=' + (inside ? 'inside' : 'outside'))).stock
  const day = (await get('sync?since=0')).settings.businessDate
  const sales = async outlet => (await get('query?type=reports&from=' + day + '&to=' + day)).outletSales.find(x => x._id === outlet)?.net ?? 0
  const name = 'QA water ' + Date.now()
  async function setup(insideBar, price) {
    const outlet = insideBar ? 'Inside bar' : 'Bar'
    await ok(act('bar.saveStock', { name, unit: 'bottle', par: 4, insideBar }))
    const stockId = (await stock(insideBar)).find(s => s.name === name).id
    assert(!(await stock(!insideBar)).some(s => s.id === stockId))
    await ok(act('stock.move', { stockId, qty: 10, kind: 'Received' }))
    const data = { name, category: 'Drinks', station: 'Bar', price, active: true, insideBar, recipe: [{ stockId, qty: 1 }] }
    assert.equal((await act('entity.save', { entity: 'menu', data: { ...data, insideBar: !insideBar } })).ok, false)
    const { id: itemId } = await ok(act('entity.save', { entity: 'menu', data }))
    const line = { itemId, name, station: 'Bar', qty: 2, price }
    const save = (extra = {}) => act('pos.save', { outlet, table: '4', lines: [line], send: true, ...extra })
    const remaining = async () => (await stock(insideBar)).find(s => s.id === stockId).onHand
    const toggle = active => ok(act('entity.save', { entity: 'menu', id: itemId, data: { ...data, active } }))
    return { outlet, line, save, remaining, toggle, initial: await sales(outlet) }
  }
  const outside = await setup(false, 500)
  const inside = await setup(true, 1200)
  for (const bar of [inside, outside]) {
    const other = bar === inside ? outside : inside
    assert.equal((await bar.save({ lines: [other.line] })).ok, false)
    const { ticket } = await ok(bar.save())
    assert.equal((await other.save({ id: ticket.id })).ok, false)
    assert.equal(await bar.remaining(), 10)
    await ok(act('pos.void', { id: ticket.id, reason: 'Training' }))
    assert.equal(await bar.remaining(), 10)
    assert.equal(await sales(bar.outlet), bar.initial)
  }
  console.log('Same-name stock, recipes, outlet boundaries, sends and voids passed')
  const page = await context.newPage()
  await page.goto('/staff/pos', { timeout: 120000 })
  for (const bar of [inside, outside]) {
    await page.getByRole('button', { name: bar === inside ? 'Inside bar' : 'Outside bar', exact: true }).click()
    const drink = page.getByRole('button', { name: new RegExp(name) })
    await drink.first().waitFor()
    assert.equal(await drink.count(), 1)
    await drink.click()
  }
  await page.getByRole('button', { name: 'Inside bar', exact: true }).click()
  await page.getByText(/Subtotal.*1 item/).first().waitFor()
  await page.close()
  const altered = await inside.save({ lines: [{ ...inside.line, price: outside.line.price }] })
  assert.equal(altered.ok, false)
  assert.match(altered.error, /price/)
  const a = (await ok(inside.save())).ticket
  const b = (await ok(outside.save())).ticket
  await inside.toggle(false)
  assert.equal((await inside.save()).ok, false)
  assert.equal((await inside.save({ id: a.id, lines: [{ ...inside.line, qty: 3 }] })).ok, false)
  assert.equal((await inside.save({ id: a.id, lines: [inside.line, inside.line] })).ok, false)
  await ok(inside.save({ id: a.id }))
  await ok(outside.save({ id: b.id }))
  await inside.toggle(true)
  console.log('Price, availability, duplicate lines and saved quantities passed')
  const settle = amount => act('pos.settle', { id: a.id, payments: [{ method: 'Cash', amount }] })
  assert.equal((await settle(1)).ok, false)
  const results = await Promise.all([settle(5000), settle(5000)])
  assert.equal(results.filter(r => r.ok).length, 1)
  assert.equal(await inside.remaining(), 8)
  assert.equal(await outside.remaining(), 10)
  const { data } = await get('sync?since=0')
  const room = data.reservations.find(r => r.status === 'checked_in')
  const guest = data.guests.find(g => g.id === room.guestId)
  const postRoom = surname => act('pos.postToRoom', { id: b.id, resId: room.id, surname })
  assert.equal((await postRoom('Wrong surname')).ok, false)
  assert.equal(await outside.remaining(), 10)
  await ok(postRoom(guest.lastName))
  assert.equal((await postRoom(guest.lastName)).ok, false)
  const folio = await get('query?type=folio&id=' + room.id)
  assert(folio.charges.some(c => c.desc.includes('Outside bar') && c.ref === '#' + b.number && c.amount === b.net))
  assert.equal(await inside.remaining(), 8)
  assert.equal(await outside.remaining(), 8)
  assert.equal(await sales(inside.outlet), inside.initial + a.net)
  assert.equal(await sales(outside.outlet), outside.initial + b.net)
  const receipts = await context.newPage()
  const dismissTour = receipts.getByRole('button', { name: 'Not now', exact: true })
  await receipts.addLocatorHandler(dismissTour, () => dismissTour.evaluate(button => button.click()))
  await receipts.goto('/staff/pos', { timeout: 90000 })
  for (const [label, own, other] of [['Inside bar', a, b], ['Outside bar', b, a]]) {
    await receipts.getByRole('button', { name: label, exact: true }).click()
    const row = receipts.getByRole('listitem').filter({ hasText: '#' + own.number })
    await row.getByRole('button', { name: 'Reprint receipt' }).click()
    const receipt = receipts.locator('.receipt')
    await receipt.waitFor()
    assert((await receipt.innerText()).includes(label))
    assert((await receipt.innerText()).includes(name))
    await receipts.getByRole('button', { name: 'Done', exact: true }).click()
    assert.equal(await receipts.getByText('#' + other.number, { exact: true }).count(), 0)
  }
  console.log('Receipt labels and recent check isolation passed')
  const c = (await ok(inside.save())).ticket
  await ok(act('pos.postToRoom', { id: c.id, resId: room.id, surname: guest.lastName }))
  const updated = await get('query?type=folio&id=' + room.id)
  assert(updated.charges.some(charge => charge.desc.includes('Inside bar') && charge.ref === '#' + c.number && charge.amount === c.net))
  assert.equal(await inside.remaining(), 6)
  assert.equal(await outside.remaining(), 8)
  assert.equal(await sales(inside.outlet), inside.initial + a.net + c.net)
  console.log('Independent drafts, concurrent settlement, room posting, stock and outlet sales passed')
} finally {
  await browser.close()
}
