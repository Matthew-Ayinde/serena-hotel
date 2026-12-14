// Double-booking test: many guests try to take the LAST room of a type at the same instant.
// Exactly one may win; everyone else must be told it is sold out before paying.
//
// 1. npm run db:test                      (a replica set: transactions are what make this safe)
// 2. start the app against it with Paystack simulated (no PAYSTACK_SECRET_KEY) or in test mode
// 3. BASE=http://localhost:3000 MONGODB_URI=... MONGODB_DB=... npm run test:concurrency
import { MongoClient } from 'mongodb'

const BASE = process.env.BASE || 'http://localhost:3000'
const RACERS = Number(process.env.RACERS || 12)
const results = []
const check = (name, ok, detail) => {
  results.push(ok)
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `\n    ${JSON.stringify(detail)}`}`)
}

const ip = () => `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}`
async function call(path, body) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip() },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  try {
    return { http: res.status, ...JSON.parse(text) }
  } catch {
    return { http: res.status, text }
  }
}
const shift = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
const run = `${Date.now().toString(36)}`
let seq = 0
const guest = () => ({ firstName: 'Race', lastName: `Guest${++seq}`, email: `race.${run}.${seq}@example.com`, phone: '+234 801 234 5678', marketing: false })

const info = await call('/api/public/info')
if (!info.ok) throw new Error(`Server not ready at ${BASE}: ${JSON.stringify(info)}`)
const today = info.today
const mode = info.checkout?.mode
if (mode === 'off') throw new Error('Online payments are off: start the server in simulated or test mode.')

const db = process.env.MONGODB_URI ? new MongoClient(process.env.MONGODB_URI) : null
const mongo = db && (await db.connect()).db(process.env.MONGODB_DB || 'serena_e2e')

// Far-future dates nobody else uses; a new window per scenario.
let offset = 400 + ((Math.random() * 200) | 0)
async function lastRoomWindow() {
  const checkIn = shift(today, offset)
  offset += 3
  const checkOut = shift(checkIn, 2)
  const q = await call(`/api/public/quote?in=${checkIn}&out=${checkOut}`)
  // The type with the fewest rooms needs the fewest fillers.
  const fits = (t) => t.plans.find((p) => !p.minNights || p.minNights <= 2)
  const type = q.types.filter((t) => t.left > 0 && !t.closed?.length && !t.minStayViolated && fits(t)).sort((a, b) => a.left - b.left)[0]
  if (!type) throw new Error(`No bookable room type for ${checkIn} – ${checkOut}`)
  const base = { typeId: type.id, checkIn, checkOut, adults: 1, children: 0, ratePlan: fits(type).id, eta: '15:00', extras: [] }
  // Fill it down to exactly one room left (reservations without payment hold rooms like any booking).
  for (let i = 0; i < type.left - 1; i++) {
    const r = await call('/api/public/reserve', { ...base, guest: guest() })
    if (!r.ok) throw new Error(`Could not fill ${type.id}: ${JSON.stringify(r)}`)
  }
  const after = await call(`/api/public/quote?in=${checkIn}&out=${checkOut}`)
  const left = after.types.find((t) => t.id === type.id).left
  if (left !== 1) throw new Error(`Expected 1 room left, got ${left}`)
  return { base, type }
}

async function booked(base) {
  if (!mongo) return null
  return mongo.collection('reservations').countDocuments({ typeId: base.typeId, status: { $in: ['confirmed', 'checked_in'] }, checkIn: { $lt: base.checkOut }, checkOut: { $gt: base.checkIn } })
}
async function sellable(typeId) {
  if (!mongo) return null
  return mongo.collection('rooms').countDocuments({ typeId, active: { $ne: false }, hk: { $ne: 'ooo' } })
}

async function race(name, kinds) {
  const { base, type } = await lastRoomWindow()
  const go = (kind) => (kind === 'pay' ? call('/api/public/book', { ...base, guest: guest(), pay: 'deposit' }) : call('/api/public/reserve', { ...base, guest: guest() }))
  const out = await Promise.all(kinds.map(go))
  const won = out.filter((r) => r.ok)
  const lost = out.filter((r) => !r.ok)
  check(`${name}: exactly 1 of ${kinds.length} gets the last ${type.id} room`, won.length === 1, out.map((r) => (r.ok ? 'ok' : `${r.http} ${r.error}`)))
  check(`${name}: everyone else is told it sold out, before paying`, lost.every((r) => r.http === 422 && /sold out|no .* rooms left/i.test(r.error ?? '')), lost.map((r) => `${r.http} ${r.error}`))
  const q = await call(`/api/public/quote?in=${base.checkIn}&out=${base.checkOut}`)
  check(`${name}: nothing left afterwards`, q.types.find((t) => t.id === type.id).left === 0)
  if (mongo) {
    const [n, cap] = [await booked(base), await sellable(base.typeId)]
    check(`${name}: database holds no more bookings than rooms (${n}/${cap})`, n <= cap, { n, cap })
  }
  return { base, won: won[0] }
}

await race('pay now × pay now', Array(RACERS).fill('pay'))
await race('reserve × reserve', Array(RACERS).fill('reserve'))
await race('pay now × reserve', Array.from({ length: RACERS }, (_, i) => (i % 2 ? 'pay' : 'reserve')))

// The winner of a pay-now race abandons Paystack: the room must come straight back.
{
  const { base, won } = await race('abandon then retry', Array(RACERS).fill('pay'))
  const ab = await call('/api/pay/abandon', { reference: won.reference })
  const q = await call(`/api/public/quote?in=${base.checkIn}&out=${base.checkOut}`)
  check('closing Paystack puts the room straight back on sale', ab.ok && q.types.find((t) => t.id === base.typeId).left === 1, { ab, left: q.types.find((t) => t.id === base.typeId).left })
  const again = await Promise.all(Array.from({ length: RACERS }, () => call('/api/public/book', { ...base, guest: guest(), pay: 'deposit' })))
  check('and the next race still has exactly one winner', again.filter((r) => r.ok).length === 1, again.map((r) => (r.ok ? 'ok' : r.error)))
}

await db?.close()
const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
