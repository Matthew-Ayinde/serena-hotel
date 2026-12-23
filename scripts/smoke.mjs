// End-to-end API smoke test against a running server (with SMTP unset, so codes come back in responses).
// Usage: BASE=http://localhost:3100 ADMIN_PASSWORD=... node scripts/smoke.mjs
const BASE = process.env.BASE || 'http://localhost:3000'
const EMAIL = process.env.ADMIN_EMAIL || 'gm@serenahotelandsuites.ng'
let PASSWORD = process.env.ADMIN_PASSWORD || 'ChangeMe!2026'
const NEW_PASSWORD = 'Serena2026!smoke'

const jar = new Map()
async function call(path, body, method) {
  const res = await fetch(BASE + path, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  })
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [kv] = c.split(';')
    const [k, v] = kv.split('=')
    if (v) jar.set(k, v)
    else jar.delete(k)
  }
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    return { ok: res.ok, status: res.status, text: text.slice(0, 120) }
  }
}
const action = (type, payload) => call('/api/staff/action', { type, payload })

let failures = 0
function check(name, cond, extra) {
  console.log(`${cond ? '✓' : '✗'} ${name}${!cond && extra ? ` → ${JSON.stringify(extra).slice(0, 300)}` : ''}`)
  if (!cond) failures++
}

async function signIn(password) {
  const r = await call('/api/auth/login', { email: EMAIL, password })
  if (!r.ok) return r
  if (r.step === 'code') return call('/api/auth/verify', { challenge: r.challenge, code: r.devCode })
  return r
}

const info = await call('/api/public/info')
check('public info / seed', info.ok && info.roomTypes?.length === 5, info)

let login = await signIn(PASSWORD)
if (!login.ok) {
  PASSWORD = NEW_PASSWORD
  login = await signIn(PASSWORD)
}
check('sign in with email code', login.ok, login)
if (login.mustChangePassword) {
  const pw = await call('/api/auth/password', { current: PASSWORD, next: NEW_PASSWORD })
  check('forced password change', pw.ok, pw)
}

let sync = await call('/api/staff/sync?since=0')
check('working set loads', sync.ok && sync.data.rooms.length === 32, { ok: sync.ok, rooms: sync.data?.rooms?.length })
const bd = sync.settings.businessDate
const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
console.log(`  business date ${bd} · ${sync.data.reservations.length} reservations · ${Math.round(JSON.stringify(sync).length / 1024)} KB`)

check('denied without PIN on me.setPin? (manager sets own PIN)', (await action('me.setPin', { pin: '2580' })).ok)

// A free Classic room for 2 nights from today+20.
const inD = shift(bd, 20), outD = shift(bd, 22)
const res = sync.data.reservations
const room = sync.data.rooms.find((r) => r.typeId === 'CLS' && r.hk !== 'ooo' && !res.some((x) => x.roomId === r.id && ['confirmed', 'checked_in'].includes(x.status) && x.checkIn < outD && x.checkOut > inD))
const created = await action('reservation.create', { guest: { firstName: 'Smoke', lastName: 'Tester', phone: '+234 800 000 0001', email: 'smoke@example.com' }, typeId: 'CLS', roomId: room.id, checkIn: inD, checkOut: outD, adults: 1, children: 0, source: 'Phone', ratePlan: 'RO' })
check('create reservation', created.ok, created)
const clash = await action('reservation.create', { guest: { firstName: 'Double', lastName: 'Booker', phone: '+234 800 000 0002', email: '' }, typeId: 'CLS', roomId: room.id, checkIn: shift(inD, 1), checkOut: shift(outD, 1), adults: 1, children: 0, source: 'Phone', ratePlan: 'RO' })
check('double booking prevented', !clash.ok && /Double booking prevented/.test(clash.error), clash)

// Concurrency: two bookings for the same room at once — exactly one may win.
const inC = shift(bd, 30), outC = shift(bd, 31)
const roomC = sync.data.rooms.find((r) => r.typeId === 'DLX' && r.hk !== 'ooo' && !res.some((x) => x.roomId === r.id && ['confirmed', 'checked_in'].includes(x.status) && x.checkIn < outC && x.checkOut > inC))
const race = await Promise.all([1, 2, 3].map((n) => action('reservation.create', { guest: { firstName: 'Race', lastName: `Guest${n}`, phone: `+234 800 000 010${n}`, email: '' }, typeId: 'DLX', roomId: roomC.id, checkIn: inC, checkOut: outC, adults: 1, children: 0, source: 'Phone', ratePlan: 'RO' })))
check('concurrent bookings: exactly one wins', race.filter((r) => r.ok).length === 1, race.map((r) => r.ok || r.error))

// Arrival today → check in → POS to room → pay → check out.
sync = await call('/api/staff/sync?since=0')
const arrival = sync.data.reservations.find((r) => r.checkIn === bd && r.status === 'confirmed' && r.roomId)
const ci = await action('reservation.checkIn', { id: arrival.id, roomId: arrival.roomId, keyCards: 2 })
check('check in arrival', ci.ok, ci)
const guest = sync.data.guests.find((g) => g.id === arrival.guestId)
const tk = await action('pos.save', { outlet: 'Restaurant', table: '4', lines: [{ itemId: 'm1', name: 'Jollof rice & grilled chicken', qty: 1, price: 9500, station: 'Kitchen' }, { itemId: 'm15', name: 'Chapman', qty: 1, price: 4500, station: 'Bar' }], send: true })
check('POS order saved and sent', tk.ok, tk)
const wrong = await action('pos.postToRoom', { id: tk.ticket.id, resId: arrival.id, surname: 'Wrongname' })
check('post to room rejects wrong surname', !wrong.ok, wrong)
const posted = await action('pos.postToRoom', { id: tk.ticket.id, resId: arrival.id, surname: guest.lastName })
check('post to room', posted.ok, posted)

const charge = await action('folio.addCharge', { resId: arrival.id, dept: 'Laundry', desc: 'Laundry · 2 items', amount: 6000 })
check('add laundry charge', charge.ok, charge)
const folio = await call(`/api/staff/query?type=folio&id=${arrival.id}`)
const laundry = folio.charges.find((c) => c.dept === 'Laundry' && !c.void)
check('void as manager', (await action('folio.void', { chargeId: laundry.id, reason: 'Price error' })).ok)

const early = await action('reservation.checkOut', { id: arrival.id })
check('check-out blocked by balance', !early.ok && /Outstanding balance/.test(early.error), early)
const due = Number(/₦([\d,]+)/.exec(early.error)?.[1].replace(/,/g, '') ?? 0)
const paid = await action('folio.pay', { resId: arrival.id, items: [{ method: 'Card', amount: Math.ceil(due / 2) }, { method: 'Cash', amount: due - Math.ceil(due / 2) }] })
check('split payment', paid.ok, paid)
const out = await action('reservation.checkOut', { id: arrival.id })
check('check out issues invoice', out.ok && /^INV-\d{6}$/.test(out.invoiceNo), out)

// Housekeeping completes the departure clean.
sync = await call('/api/staff/sync?since=0')
check('departure room sent to housekeeping', sync.data.rooms.some(r => r.id === arrival.roomId && r.hk === 'dirty'))
const turnover = sync.data.tasks.find(t => t.roomId === arrival.roomId && t.type === 'Departure clean' && t.status === 'todo')
check('manager receives unassigned departure clean', turnover?.assignee === '')
if (turnover) {
  check('manager starts cleaning', (await action('task.start', { id: turnover.id })).ok)
  check('manager confirms cleaning', (await action('task.complete', { id: turnover.id })).ok)
}

// Public booking with a promo code, then guest portal.
const quote = await call(`/api/public/quote?in=${shift(bd, 3)}&out=${shift(bd, 5)}&promo=DIRECT10`)
check('public quote with promo', quote.ok && quote.promo?.percent === 10, quote)
// Checkout runs in simulated mode here (no PAYSTACK_SECRET_KEY). See scripts/paystack-e2e.mjs for the real flow.
const checkout = await call('/api/public/book', { guest: { firstName: 'Web', lastName: 'Guest', email: 'web.guest@example.com', phone: '+234 801 234 5678', marketing: true }, typeId: 'DLX', checkIn: shift(bd, 3), checkOut: shift(bd, 5), adults: 2, children: 0, ratePlan: 'RO', eta: '15:00', promoCode: 'DIRECT10', extras: ['pickup'] })
check('website checkout started', checkout.ok && checkout.reference && checkout.amount > 0, checkout)
const verified = await call('/api/pay/verify', { reference: checkout.reference })
const web = { code: verified.result?.code, paid: verified.result?.paid, total: verified.result?.total }
check('website booking paid in full (Paystack simulated)', verified.status === 'done' && web.paid > 0 && web.total === web.paid, verified)
// Reserve: holds the room without payment; the guest pays the full total later from the portal.
const reserved = await call('/api/public/reserve', { guest: { firstName: 'Web', lastName: 'Reserver', email: 'web.reserver@example.com', phone: '+234 801 234 5679', marketing: false }, typeId: 'SDX', checkIn: shift(bd, 4), checkOut: shift(bd, 6), adults: 1, children: 0, ratePlan: 'RO', eta: '15:00', extras: [] })
check('reserve without paying', reserved.ok && reserved.code && reserved.total > 0 && !('deposit' in reserved), reserved)
const savedJar = new Map(jar)
jar.clear()
const ps = await call('/api/portal/start', { ref: reserved.code, email: 'web.reserver@example.com' })
check('portal code', ps.ok && ps.devCode, ps)
check('portal verify', (await call('/api/portal/verify', { challenge: ps.challenge, code: ps.devCode })).ok)
const pb = await call('/api/portal/booking')
check('portal booking view', pb.ok && pb.reservation.code === reserved.code && pb.hold?.active, pb)
check('portal cannot post a payment directly', !(await call('/api/portal/action', { type: 'portal.pay', payload: {} })).ok)
const bal = await call('/api/portal/pay', {})
check('portal balance checkout', bal.ok && bal.amount === pb.totals.balance, bal)
check('portal balance is the full total', bal.amount === reserved.total, bal)
check('portal pay balance', (await call('/api/pay/verify', { reference: bal.reference })).status === 'done')
const pb2 = await call('/api/portal/booking')
check('paying in full secures the reservation', pb2.ok && !pb2.hold && pb2.totals.balance <= 0, pb2)
check('portal online check-in', (await call('/api/portal/action', { type: 'portal.precheckin', payload: { eta: '14:00', requests: 'High floor' } })).ok)
for (const [k, v] of savedJar) jar.set(k, v)

// Permissions: a role without access is refused.
check('unknown action refused', !(await action('nope.nope', {})).ok)

// A live smoke run must never advance an open hotel day.
check('undated audit refused', !(await action('system.nightAudit', {})).ok)
check('stale closeout refused', !(await action('system.nightAudit', { businessDate: shift(bd, -1) })).ok)
check('roster editing removed', !(await action('roster.set', { staffId: 'u-gm', date: bd, shift: 'Morning' })).ok)

const reports = await call('/api/staff/query?type=reports&days=30')
check('reports', reports.ok && reports.stats.length >= 30, { ok: reports.ok, n: reports.stats?.length })
const auditLog = await call('/api/staff/query?type=audit&limit=5')
check('audit log written', auditLog.ok && auditLog.total > 10, auditLog.total)

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
