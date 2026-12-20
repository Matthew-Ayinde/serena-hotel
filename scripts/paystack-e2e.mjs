// End-to-end test of the Paystack flow against a mock Paystack API.
//
// 1. node scripts/test-db.mjs                                 (prints MONGODB_URI)
// 2. MONGODB_URI=... PAYSTACK_SECRET_KEY=sk_test_e2e PAYSTACK_API_BASE=http://127.0.0.1:4010 \
//    SMTP_USER= SMTP_PASS= HOTEL_NOTIFY_EMAIL= AUTH_SECRET=e2e-secret-e2e-secret-e2e npx next dev -p 3100
// 3. BASE=http://localhost:3100 MONGODB_URI=... AUTH_SECRET=e2e-secret-e2e-secret-e2e node scripts/paystack-e2e.mjs
import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { SignJWT } from 'jose'
import { MongoClient } from 'mongodb'

const BASE = process.env.BASE || 'http://localhost:3100'
const SECRET = process.env.PAYSTACK_SECRET_KEY || 'sk_test_e2e'
const PORT = Number(process.env.MOCK_PORT || 4010)

/* ── Mock Paystack ─────────────────────────────────────────────────────────── */
const txs = new Map() // reference → { amount, email, status, paid }
const refunds = []
let failInit = false
const mock = createServer(async (req, res) => {
  let raw = ''
  for await (const c of req) raw += c
  const send = (code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  if (req.headers.authorization !== `Bearer ${SECRET}`) return send(401, { status: false, message: 'Invalid key' })
  const body = raw ? JSON.parse(raw) : {}
  if (req.method === 'POST' && req.url === '/transaction/initialize') {
    if (failInit) return send(500, { status: false, message: 'Mock outage' })
    if (!Number.isInteger(body.amount) || body.amount <= 0 || body.currency !== 'NGN' || !body.email || !body.reference || !body.callback_url) return send(400, { status: false, message: 'Bad init', body })
    if (txs.has(body.reference)) return send(400, { status: false, message: 'Duplicate Transaction Reference' })
    txs.set(body.reference, { amount: body.amount, email: body.email, status: 'abandoned', metadata: body.metadata })
    return send(200, { status: true, data: { authorization_url: `https://checkout.paystack.com/mock-${body.reference}`, access_code: `ac_${body.reference}`, reference: body.reference } })
  }
  const vm = req.url.match(/^\/transaction\/verify\/(.+)$/)
  if (req.method === 'GET' && vm) {
    const t = txs.get(decodeURIComponent(vm[1]))
    if (!t) return send(400, { status: false, message: 'Transaction reference not found' })
    return send(200, { status: true, data: { status: t.status, reference: decodeURIComponent(vm[1]), amount: t.paid ?? t.amount, currency: t.currency ?? 'NGN', channel: 'card', paid_at: t.status === 'success' ? new Date().toISOString() : null } })
  }
  if (req.method === 'POST' && req.url === '/refund') {
    refunds.push(body.transaction)
    return send(200, { status: true, data: { status: 'pending' } })
  }
  send(404, { status: false, message: 'Not found' })
})
await new Promise((r) => mock.listen(PORT, '127.0.0.1', r))
const payOnPaystack = (ref, override = {}) => Object.assign(txs.get(ref), { status: 'success' }, override)

/* ── Helpers ───────────────────────────────────────────────────────────────── */
const db = (await new MongoClient(process.env.MONGODB_URI).connect()).db(process.env.MONGODB_DB || 'serena_hms')
let failures = 0
function check(name, cond, extra) {
  console.log(`${cond ? '✓' : '✗'} ${name}${!cond && extra !== undefined ? ` → ${JSON.stringify(extra).slice(0, 400)}` : ''}`)
  if (!cond) failures++
}
function client() {
  const jar = new Map()
  return async (path, body, headers = {}) => {
    const res = await fetch(BASE + path, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(';')
      const i = kv.indexOf('=')
      jar.set(kv.slice(0, i), kv.slice(i + 1))
    }
    const text = await res.text()
    try {
      return { http: res.status, ...JSON.parse(text) }
    } catch {
      return { http: res.status, text }
    }
  }
}
const call = client()
const shift = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
const sign = (raw) => createHmac('sha512', SECRET).update(raw).digest('hex')
const webhook = (event) => {
  const raw = JSON.stringify(event)
  return call('/api/paystack/webhook', raw, { 'x-paystack-signature': sign(raw) })
}
const paymentsFor = (ref) => db.collection('payments').countDocuments({ ref })

const info = await call('/api/public/info')
check('info reports test mode', info.ok && info.checkout?.mode === 'test', info.checkout)
const bd = info.today
let day = 20
const booking = (over = {}) => {
  const checkIn = shift(bd, day)
  day += 3
  return { guest: { firstName: 'Ada', lastName: 'Eze', email: `ada.${day}@example.com`, phone: '+234 801 234 5678', marketing: false }, typeId: 'DLX', checkIn, checkOut: shift(checkIn, 2), adults: 2, children: 0, ratePlan: 'RO', eta: '15:00', extras: ['pickup'], ...over }
}

/* ── 1. Happy path: checkout → unpaid → paid → booked once ─────────────────── */
const b1 = booking()
const s1 = await call('/api/public/book', b1)
check('checkout starts with Paystack', s1.ok && s1.mode === 'test' && s1.accessCode && s1.authorizationUrl?.startsWith('https://checkout.paystack.com/'), s1)
check('Paystack charged the server-computed amount in kobo', txs.get(s1.reference)?.amount === s1.amount * 100, { mock: txs.get(s1.reference), amount: s1.amount })
const resBefore = await db.collection('reservations').countDocuments({})
const held1 = await db.collection('payIntents').findOne({ _id: s1.reference })
const hold1 = held1?.resId && (await db.collection('reservations').findOne({ _id: held1.resId }))
check('checkout holds the room while the guest pays', hold1?.status === 'confirmed' && hold1?.hold?.checkout === true && new Date(hold1.hold.until) > new Date(), hold1?.hold)
const v0 = await call('/api/pay/verify', { reference: s1.reference })
check('verify before paying → unpaid, nothing posted', v0.status === 'unpaid' && (await db.collection('reservations').countDocuments({})) === resBefore && (await paymentsFor(s1.reference)) === 0, v0)
payOnPaystack(s1.reference)
const v1 = await call('/api/pay/verify', { reference: s1.reference })
check('verify after paying → booked', v1.status === 'done' && v1.kind === 'booking' && /-\d+$/.test(v1.result?.code) && v1.result.paid === s1.amount, v1)
const r1 = await db.collection('reservations').findOne({ code: v1.result?.code })
check('reservation is confirmed and from the website', r1?.status === 'confirmed' && r1?.source === 'Website')
check('the held booking became the booking (hold lifted)', r1?._id === held1?.resId && !r1?.hold, r1?.hold)
const p1 = await db.collection('payments').findOne({ ref: s1.reference })
check('payment posted with the Paystack reference and real amount', p1?.method === 'Paystack' && p1?.amount === s1.amount && p1?.resId === r1?._id, p1)
check('pay now charges the full stay total', v1.result.total === v1.result.paid, v1.result)

/* ── 2. Idempotency: verify again, webhook, and a burst in parallel ────────── */
const v1b = await call('/api/pay/verify', { reference: s1.reference })
check('second verify returns the same booking', v1b.status === 'done' && v1b.result?.code === v1.result.code)
const wh1 = await webhook({ event: 'charge.success', data: { reference: s1.reference } })
check('webhook after verify → 200', wh1.http === 200, wh1)
check('still exactly one payment', (await paymentsFor(s1.reference)) === 1)

const s2 = await call('/api/public/book', booking())
payOnPaystack(s2.reference)
const resCount = await db.collection('reservations').countDocuments({})
const burst = await Promise.all([
  ...Array.from({ length: 6 }, () => call('/api/pay/verify', { reference: s2.reference })),
  ...Array.from({ length: 3 }, () => webhook({ event: 'charge.success', data: { reference: s2.reference } })),
])
let final = await call('/api/pay/verify', { reference: s2.reference })
for (let i = 0; i < 10 && final.status !== 'done'; i++) {
  await new Promise((r) => setTimeout(r, 500))
  final = await call('/api/pay/verify', { reference: s2.reference })
}
check('parallel verify + webhooks → one booking, one payment', final.status === 'done' && (await db.collection('reservations').countDocuments({})) === resCount && (await paymentsFor(s2.reference)) === 1, { final, burst: burst.map((b) => b.status ?? b.http) })
check('pay in full → nothing left to pay', final.result?.total === final.result?.paid, final.result)

/* ── 3. Webhook security ───────────────────────────────────────────────────── */
const s3 = await call('/api/public/book', booking())
payOnPaystack(s3.reference)
const raw = JSON.stringify({ event: 'charge.success', data: { reference: s3.reference } })
const bad = await call('/api/paystack/webhook', raw, { 'x-paystack-signature': 'deadbeef'.repeat(16) })
check('webhook with a bad signature → 401, nothing posted', bad.http === 401 && (await paymentsFor(s3.reference)) === 0, bad)
const unsigned = await call('/api/paystack/webhook', raw)
check('webhook without a signature → 401', unsigned.http === 401)
const good = await webhook({ event: 'charge.success', data: { reference: s3.reference } })
check('signed webhook alone completes the booking', good.http === 200 && (await paymentsFor(s3.reference)) === 1, good)
const other = await webhook({ event: 'charge.success', data: { reference: 'someone-elses-ref-123' } })
check('webhook for an unknown reference → 200 (acknowledged)', other.http === 200)
const forged = await webhook({ event: 'charge.success', data: { reference: (await call('/api/public/book', booking())).reference } })
const forgedRef = [...txs.keys()].at(-1)
check('signed webhook for an UNPAID transaction posts nothing (re-verified with Paystack)', forged.http === 200 && (await paymentsFor(forgedRef)) === 0)

/* ── 4. Amount tampering ───────────────────────────────────────────────────── */
const s4 = await call('/api/public/book', booking())
payOnPaystack(s4.reference, { paid: 100 })
const v4 = await call('/api/pay/verify', { reference: s4.reference })
check('wrong amount → failed, no booking, no payment', v4.status === 'failed' && (await paymentsFor(s4.reference)) === 0, v4)
const s4b = await call('/api/public/book', booking())
payOnPaystack(s4b.reference, { currency: 'USD' })
check('wrong currency → failed', (await call('/api/pay/verify', { reference: s4b.reference })).status === 'failed')
const tamper = await call('/api/public/book', { ...booking(), amount: 100, total: 100, dueNow: 100 })
check('browser-supplied amounts are ignored', tamper.ok && tamper.amount > 100 * 10, tamper)

/* ── 5. Abandoned checkout releases the room; a late payment after that is refunded if sold out ── */
const soldIn = shift(bd, 200)
const s5 = await call('/api/public/book', booking({ typeId: 'EXS', checkIn: soldIn, checkOut: shift(soldIn, 1), adults: 1 }))
check('suite checkout starts', s5.ok, s5)
const i5 = await db.collection('payIntents').findOne({ _id: s5.reference })
const ab = await call('/api/pay/abandon', { reference: s5.reference })
check('closing Paystack releases the held room at once (no trace left)', ab.ok && ab.status === 'unpaid' && !(await db.collection('reservations').findOne({ _id: i5.resId })), ab)
const prs = await db.collection('rooms').find({ typeId: 'EXS' }).toArray()
await db.collection('rooms').updateMany({ typeId: 'EXS' }, { $set: { hk: 'ooo' } })
payOnPaystack(s5.reference)
const v5 = await call('/api/pay/verify', { reference: s5.reference })
check('sold out after payment → refunded automatically', v5.status === 'refunded' && refunds.includes(s5.reference) && /refunded/i.test(v5.error ?? ''), v5)
check('no payment posted for the refunded booking', (await paymentsFor(s5.reference)) === 0)
for (const r of prs) await db.collection('rooms').updateOne({ _id: r._id }, { $set: { hk: r.hk } })
const v5b = await call('/api/pay/verify', { reference: s5.reference })
check('refunded stays refunded (no late booking)', v5b.status === 'refunded' && refunds.filter((x) => x === s5.reference).length === 1, v5b)

/* ── 6. Validation and outages ─────────────────────────────────────────────── */
const closed = await call('/api/public/book', booking({ checkIn: shift(bd, -2), checkOut: shift(bd, 1) }))
check('past dates refused before Paystack is called', !closed.ok && closed.http === 422, closed)
failInit = true
const before = await db.collection('payIntents').countDocuments({})
const outage = await call('/api/public/book', booking())
failInit = false
const resNow = await db.collection('reservations').countDocuments({ status: 'confirmed', 'hold.checkout': true })
failInit = true
const outage2 = await call('/api/public/book', booking(), { 'x-forwarded-for': '10.9.8.7' })
failInit = false
check('Paystack outage → friendly error, no intent left behind', !outage.ok && outage.http === 502 && (await db.collection('payIntents').countDocuments({})) === before, outage)
check('Paystack outage → the room held for it is released', !outage2.ok && outage2.http === 502 && (await db.collection('reservations').countDocuments({ status: 'confirmed', 'hold.checkout': true })) === resNow)
check('verify with a malformed reference → 400', (await call('/api/pay/verify', { reference: '../../x' })).http === 400)
check('verify unknown reference → unknown', (await call('/api/pay/verify', { reference: 'srn-nope-000000' })).status === 'unknown')

/* ── 7. Bypasses are closed ────────────────────────────────────────────────── */
const guest = client()
const ps = await guest('/api/portal/start', { ref: v1.result.code, email: b1.guest.email })
await guest('/api/portal/verify', { challenge: ps.challenge, code: ps.devCode })
// The initial checkout paid the full stay. Create a real balance for the portal test.
await db.collection('charges').insertOne({
  _id: 'c_portal_' + r1._id, resId: r1._id, date: bd, time: new Date().toISOString(),
  dept: 'Laundry', desc: 'Laundry', amount: 3000, by: 'e2e', _u: new Date(),
})
const pb = await guest('/api/portal/booking')
check('guest portal signs in', pb.ok && pb.checkout?.mode === 'test', ps)
const direct = await guest('/api/portal/action', { type: 'portal.pay', payload: {} })
check('portal cannot post a payment without paying', !direct.ok)
const direct2 = await guest('/api/portal/action', { type: 'portal.recordPayment', payload: { payment: { ref: 'srn-fake-123456', amount: 999999 } } })
check('portal cannot call the internal record command', !direct2.ok)

/* ── 8. Guest portal balance ───────────────────────────────────────────────── */
const sb = await guest('/api/portal/pay', {})
check('portal checkout charges exactly the balance', sb.ok && sb.amount === pb.totals.balance && txs.get(sb.reference)?.amount === pb.totals.balance * 100, { sb, balance: pb.totals.balance })
check('balance not posted before paying', (await guest('/api/pay/verify', { reference: sb.reference })).status === 'unpaid')
payOnPaystack(sb.reference)
const vb = await guest('/api/pay/verify', { reference: sb.reference })
check('balance payment posted', vb.status === 'done' && vb.kind === 'balance' && vb.result?.balance === 0, vb)
const pb2 = await guest('/api/portal/booking')
check('portal shows nothing left to pay', pb2.totals.balance === 0, pb2.totals)
const again = await guest('/api/portal/pay', {})
check('second portal checkout refused (fully paid)', !again.ok && /fully paid/i.test(again.error), again)

/* ── 9. Staff payment link ─────────────────────────────────────────────────── */
const v2res = await db.collection('reservations').findOne({ code: v1.result.code })
await db.collection('charges').insertOne({ _id: 'c_e2e_minibar', resId: v2res._id, date: bd, time: new Date().toISOString(), dept: 'Minibar', desc: 'Minibar', amount: 20000, by: 'e2e', _u: new Date() })
const key = new TextEncoder().encode(process.env.AUTH_SECRET)
const token = await new SignJWT({ kind: 'pay', resId: v2res._id, amount: '5000' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)
const pl = await call(`/api/public/paylink?t=${encodeURIComponent(token)}`)
check('payment link shows the link amount (below the balance)', pl.ok && pl.amount === 5000 && !pl.settled && pl.mode === 'test', pl)
const sl = await call('/api/public/paylink', { t: token })
check('payment link checkout', sl.ok && sl.amount === 5000, sl)
payOnPaystack(sl.reference)
const vl = await call('/api/pay/verify', { reference: sl.reference })
check('payment link payment posted', vl.status === 'done' && vl.result?.paid === 5000, vl)
const big = await new SignJWT({ kind: 'pay', resId: v2res._id, amount: '99999999' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)
const pl2 = await call(`/api/public/paylink?t=${encodeURIComponent(big)}`)
check('payment link is capped at what is still owed', pl2.ok && pl2.amount > 0 && pl2.amount < 99999999, pl2)
const forgedLink = await call('/api/public/paylink', { t: token.slice(0, -4) + 'AAAA' })
check('tampered payment link refused', !forgedLink.ok && forgedLink.http === 410)

/* ── 10. Hosted-page return route renders ──────────────────────────────────── */
const page = await fetch(`${BASE}/pay/return?reference=${s1.reference}&trxref=${s1.reference}`)
check('/pay/return page renders', page.status === 200)

mock.close()
console.log(failures ? `\n${failures} check(s) failed` : '\nAll Paystack checks passed')
process.exit(failures ? 1 : 0)
