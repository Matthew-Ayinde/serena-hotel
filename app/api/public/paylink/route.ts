import { verifyLink } from '@/lib/server/auth'
import { runCommand, WEB_ACTOR } from '@/lib/server/commands'
import { getDb, out } from '@/lib/server/db'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import { sweepHolds } from '@/lib/server/holds'
import { paymentInfo, startBalanceCheckout } from '@/lib/server/payments'
import { holdActive, holdExpired } from '@/lib/holds'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'
import type { Reservation } from '@/lib/types'

async function link(token: string) {
  const data = await verifyLink(token)
  if (!data || data.kind !== 'pay' || !data.resId) return null
  const cap = Number(data.amount)
  return { resId: data.resId, cap: Number.isFinite(cap) && cap > 0 ? Math.round(cap) : undefined }
}

export const GET = handle(async (req: Request) => {
  await ready()
  const l = await link(new URL(req.url).searchParams.get('t') ?? '')
  if (!l) return bad('This payment link has expired. Ask the hotel for a new one.', 410)
  await sweepHolds()
  const db = await getDb()
  const res = out<Reservation>(await db.collection('reservations').findOne({ _id: l.resId as never }))
  if (!res) return bad('Booking not found.', 404)
  const guest = await db.collection('guests').findOne({ _id: res.guestId as never })
  const due = await runCommand(WEB_ACTOR, 'portal.balance', { resId: l.resId, cap: l.cap }, { system: true, internal: true })
  const held = holdActive(res)
  const deposit = held ? await runCommand(WEB_ACTOR, 'portal.balance', { resId: l.resId, cap: l.cap, option: 'deposit' }, { system: true, internal: true }) : null
  return json({
    ok: true,
    code: res.code,
    amount: due.ok ? (due.amount as number) : 0,
    settled: !due.ok,
    note: due.ok ? undefined : due.error,
    first: guest?.firstName,
    checkIn: res.checkIn,
    checkOut: res.checkOut,
    hold: held ? { until: res.hold!.until, deposit: deposit?.ok ? (deposit.amount as number) : 0 } : undefined,
    expired: holdExpired(res),
    rebookUrl: `/book?in=${res.checkIn}&out=${res.checkOut}&type=${res.typeId}`,
    ...paymentInfo(),
  })
})

/** Starts Paystack checkout. The amount is the link amount, capped at what is still owed. */
export const POST = handle(async (req: Request) => {
  await ready()
  const rl = await rateLimit(`pay:${clientIp(req)}`, 15, 600)
  if (!rl.ok) return bad('Too many attempts. Please wait a few minutes.', 429)
  const { t, option } = await body<{ t?: string; option?: string }>(req)
  const l = await link(t ?? '')
  if (!l) return bad('This payment link has expired. Ask the hotel for a new one.', 410)
  const r = await startBalanceCheckout(l.resId, 'link', l.cap, option === 'deposit' ? 'deposit' : 'full')
  return r.ok ? json(r) : bad(r.error, r.status ?? 422)
})
