import 'server-only'
import { naira } from '../format'
import type { Settings } from '../types'
import { getSettings } from './auth'
import { runCommand, WEB_ACTOR, type CommandResult } from './commands'
import type { WebBookInput } from './commands/portal'
import { getDb } from './db'
import { sweepHolds } from './holds'
import { env } from './env'
import { emails, sendMail } from './mailer'
import { initialize, newReference, payMode, PaystackError, refund, toKobo, verify, type PayMode, type VerifyData } from './paystack'

/**
 * One online payment attempt. `_id` is the Paystack reference.
 *
 * pending → processing → done        (payment posted / booking created)
 *                      → refunded    (paid, but the booking could not be made, so the money went back)
 *                      → failed      (paid, but needs a person: wrong amount, or the refund failed)
 */
export interface PayIntent {
  _id: string
  kind: 'booking' | 'balance'
  source: 'web' | 'portal' | 'link'
  status: 'pending' | 'processing' | 'done' | 'refunded' | 'failed'
  mode: PayMode
  /** Naira. */
  amount: number
  email: string
  resId?: string
  booking?: WebBookInput
  createdAt: Date
  claimedAt?: Date
  /** The guest closed Paystack without paying; the room held for this checkout was released. */
  abandonedAt?: Date
  paidAt?: string
  channel?: string
  result?: Record<string, unknown>
  error?: string
}

export type CheckoutStart =
  | { ok: true; reference: string; amount: number; mode: PayMode; accessCode?: string; authorizationUrl?: string }
  | { ok: false; error: string; status?: number }

export type PayOutcome = {
  status: 'done' | 'refunded' | 'failed' | 'unpaid' | 'processing' | 'unknown'
  kind?: PayIntent['kind']
  amount?: number
  result?: Record<string, unknown>
  error?: string
}

const intents = async () => {
  const db = await getDb()
  const col = db.collection<PayIntent>('payIntents')
  if (!indexed) {
    indexed = true
    Promise.all([col.createIndex({ status: 1, createdAt: 1 }), col.createIndex({ resId: 1, status: 1 }), db.collection('payments').createIndex({ ref: 1 })]).catch(() => (indexed = false))
  }
  return col
}
let indexed = false

const UNAVAILABLE = 'Online payment is not available right now. Please call the hotel to book or pay.'

async function begin(i: Omit<PayIntent, '_id' | 'status' | 'mode' | 'createdAt'>, meta: Record<string, unknown>): Promise<CheckoutStart> {
  const mode = payMode()
  if (mode === 'off') {
    console.error('[paystack] PAYSTACK_SECRET_KEY is not set: online payments are disabled.')
    return { ok: false, error: UNAVAILABLE, status: 503 }
  }
  const reference = newReference()
  const col = await intents()
  await col.insertOne({ _id: reference, ...i, status: 'pending', mode, createdAt: new Date() })
  if (mode === 'simulated') return { ok: true, reference, amount: i.amount, mode }
  try {
    const init = await initialize({
      email: i.email,
      amountKobo: toKobo(i.amount),
      reference,
      callbackUrl: `${env.siteUrl}/pay/return`,
      metadata: { ...meta, kind: i.kind, source: i.source, cancel_action: `${env.siteUrl}/pay/return?reference=${reference}&cancelled=1` },
    })
    return { ok: true, reference, amount: i.amount, mode, accessCode: init.access_code, authorizationUrl: init.authorization_url }
  } catch (e) {
    await col.deleteOne({ _id: reference })
    console.error('[paystack] initialize failed:', (e as Error).message)
    return { ok: false, error: 'We could not start the payment with Paystack. Please try again in a moment.', status: 502 }
  }
}

const validEmail = (e?: string) => !!e && /^\S+@\S+\.\S+$/.test(e)

/** Starts checkout for a new website booking. The amount comes from the server's own quote. */
export async function startBookingCheckout(booking: unknown): Promise<CheckoutStart> {
  if (payMode() === 'off') return { ok: false, error: UNAVAILABLE, status: 503 }
  await sweepHolds()
  // Holds the room for the length of the payment, so a second guest is told it is sold out before
  // paying, instead of paying and being refunded.
  const check = await runCommand(WEB_ACTOR, 'web.checkout', booking, { system: true, internal: true })
  if (!check.ok) return { ok: false, error: check.error, status: check.server ? 500 : 422 }
  const b = booking as WebBookInput
  const resId = check.resId as string
  const start = await begin(
    { kind: 'booking', source: 'web', amount: check.dueNow as number, email: b.guest.email.trim().toLowerCase(), booking: b, resId },
    { guest: `${b.guest.firstName} ${b.guest.lastName}`, room_type: check.typeName, check_in: b.checkIn, check_out: b.checkOut },
  )
  if (!start.ok) await releaseNow(resId)
  return start
}

const releaseNow = (resId: string) =>
  runCommand(WEB_ACTOR, 'hold.release', { resId, now: true }, { system: true, internal: true }).catch((e) => console.error('[paystack] release hold', resId, (e as Error).message))

/**
 * The guest closed Paystack without paying: release the room at once instead of after the grace
 * period. Paystack is asked first, so a payment that did go through is posted, never dropped.
 */
export async function abandonCheckout(reference: string): Promise<PayOutcome> {
  const col = await intents()
  const intent = await col.findOne({ _id: reference })
  if (!intent) return { status: 'unknown' }
  if (intent.kind !== 'booking' || !intent.resId || intent.status !== 'pending') return outcome(intent)
  if (intent.mode !== 'simulated') {
    const tx = await verify(reference).catch(() => null)
    if (tx?.status === 'success') return fulfil(reference)
  }
  // Stays pending, so a payment that still lands later is posted (re-booked, or refunded if sold out).
  const marked = await col.updateOne({ _id: reference, status: 'pending' }, { $set: { abandonedAt: new Date() } })
  if (marked.modifiedCount) await releaseNow(intent.resId)
  return { status: 'unpaid', kind: intent.kind }
}

export type ReserveResult =
  | { ok: true; code: string; typeName: string; total: number; deposit: number; until: string; payUrl: string }
  | { ok: false; error: string; status?: number }

/** "Reserve now, pay later": holds the room without taking money. Pricing is the server's own. */
export async function startReservation(booking: unknown): Promise<ReserveResult> {
  // A guest who cannot pay online could never secure the hold.
  if (payMode() === 'off') return { ok: false, error: UNAVAILABLE, status: 503 }
  await sweepHolds()
  const r = await runCommand(WEB_ACTOR, 'web.reserve', booking, { system: true, internal: true })
  if (!r.ok) return { ok: false, error: r.error, status: r.server ? 500 : 422 }
  return { ok: true, code: r.code as string, typeName: r.typeName as string, total: r.total as number, deposit: r.deposit as number, until: r.until as string, payUrl: r.payUrl as string }
}

/** Starts checkout for a balance on an existing booking (guest portal or a staff payment link). */
export async function startBalanceCheckout(resId: string, source: 'portal' | 'link', cap?: number, option?: 'full' | 'deposit'): Promise<CheckoutStart> {
  await sweepHolds()
  const due = await runCommand(WEB_ACTOR, 'portal.balance', { resId, cap, option }, { system: true, internal: true })
  if (!due.ok) return { ok: false, error: due.error, status: due.server ? 500 : 422 }
  const settings = (await getSettings()) as Settings
  const email = validEmail(due.email as string) ? (due.email as string) : settings.hotel.email
  return begin({ kind: 'balance', source, amount: due.amount as number, email, resId }, { booking: due.code, guest: due.first })
}

const outcome = (i: PayIntent): PayOutcome => ({
  status: i.status === 'pending' ? 'unpaid' : i.status,
  kind: i.kind,
  amount: i.amount,
  result: i.result,
  error: i.error,
})

async function alertHotel(title: string, lines: [string, string][], note: string) {
  const settings = (await getSettings()) as Settings | null
  const to = settings?.notifyEmail
  if (!settings || !to) return console.error(`[paystack] ${title}`, lines)
  await sendMail({ to, ...emails.hotelAlert(settings.hotel, title, lines, note) }).catch((e) => console.error('[mail]', e))
}

const STALE_MS = 2 * 60_000

/**
 * Confirms a payment with Paystack and posts it exactly once.
 * Safe to call any number of times, from the browser callback, the webhook and the cron.
 */
export async function fulfil(reference: string): Promise<PayOutcome> {
  const col = await intents()
  let intent = await col.findOne({ _id: reference })
  if (!intent) return { status: 'unknown', error: 'We could not find this payment.' }
  if (intent.status === 'done' || intent.status === 'refunded' || intent.status === 'failed') return outcome(intent)
  if (intent.status === 'processing' && intent.claimedAt && Date.now() - intent.claimedAt.getTime() < STALE_MS) return outcome(intent)

  // 1. Ask Paystack (never trust the browser) whether the money arrived.
  let tx: VerifyData | null
  if (intent.mode === 'simulated') {
    if (payMode() !== 'simulated') return { status: 'failed', kind: intent.kind, error: 'This test payment can no longer be completed. Please start again.' }
    tx = { status: 'success', reference, amount: toKobo(intent.amount), currency: 'NGN', channel: 'simulated', paid_at: new Date().toISOString() }
  } else {
    tx = await verify(reference)
  }
  if (!tx || tx.status !== 'success') return { ...outcome(intent), status: intent.status === 'processing' ? 'processing' : 'unpaid' }

  // 2. Claim the intent so only one caller posts it. A stale claim (crashed worker) can be taken over;
  //    the commands also refuse a reference that is already on a folio.
  const claimed = await col.findOneAndUpdate(
    { _id: reference, $or: [{ status: 'pending' }, { status: 'processing', claimedAt: { $lt: new Date(Date.now() - STALE_MS) } }] },
    { $set: { status: 'processing', claimedAt: new Date(), ...(tx.paid_at ? { paidAt: tx.paid_at } : {}), ...(tx.channel ? { channel: tx.channel } : {}) } },
    { returnDocument: 'after' },
  )
  if (!claimed) {
    intent = await col.findOne({ _id: reference })
    return intent ? outcome(intent) : { status: 'unknown' }
  }
  intent = claimed

  const paid = Math.round(tx.amount / 100)
  // 3. The amount and currency must be exactly what we asked for.
  if (tx.currency !== 'NGN' || tx.amount !== toKobo(intent.amount)) {
    const error = 'The amount paid does not match this booking. The hotel has been alerted and will contact you.'
    await col.updateOne({ _id: reference }, { $set: { status: 'failed', error } })
    await alertHotel('Paystack payment needs review', [['Reference', reference], ['Expected', naira(intent.amount)], ['Received', `${tx.currency} ${(tx.amount / 100).toLocaleString()}`]], 'The payment did not match what was charged and was not posted to any folio. Check it in the Paystack dashboard.')
    return { status: 'failed', kind: intent.kind, amount: intent.amount, error }
  }

  // 4. Post it.
  let r: CommandResult
  try {
    r =
      intent.kind === 'booking'
        ? await runCommand(WEB_ACTOR, 'web.book', { ...intent.booking, resId: intent.resId, payment: { ref: reference, amount: paid } }, { system: true, internal: true })
        : await runCommand(WEB_ACTOR, 'portal.recordPayment', { resId: intent.resId, payment: { ref: reference, amount: paid } }, { system: true, internal: true })
  } catch (e) {
    r = { ok: false, error: String((e as Error).message), server: true }
  }

  if (r.ok) {
    const { ok: _ok, ...result } = r
    void _ok
    await col.updateOne({ _id: reference }, { $set: { status: 'done', result }, $unset: { error: '' } })
    return { status: 'done', kind: intent.kind, amount: paid, result }
  }
  if (r.server) {
    // Temporary problem (database, network): release the claim so the next call retries.
    await col.updateOne({ _id: reference }, { $set: { status: 'pending' }, $unset: { claimedAt: '' } })
    return { status: 'processing', kind: intent.kind, amount: paid, error: 'Your payment went through. We are finishing your booking, so please wait a moment.' }
  }

  // 5. The booking could not be made (sold out while paying, dates closed…). Give the money back.
  return refundIntent(intent, paid, r.error)
}

async function refundIntent(intent: PayIntent, paid: number, reason: string): Promise<PayOutcome> {
  const col = await intents()
  const who = intent.booking ? `${intent.booking.guest.firstName} ${intent.booking.guest.lastName} <${intent.email}>` : intent.email
  try {
    if (intent.mode !== 'simulated') await refund(intent._id, `Booking could not be completed: ${reason}`)
    const error = `${reason} Your payment of ${naira(paid)} has been refunded in full. It can take 5–10 working days to reach your account.`
    await col.updateOne({ _id: intent._id }, { $set: { status: 'refunded', error } })
    await alertHotel('Online payment refunded', [['Reference', intent._id], ['Guest', who], ['Amount', naira(paid)], ['Reason', reason]], 'The guest paid, but the booking could not be completed, so Paystack is refunding the payment automatically.')
    return { status: 'refunded', kind: intent.kind, amount: paid, error }
  } catch (e) {
    const msg = e instanceof PaystackError ? e.message : String(e)
    const error = `${reason} Your payment of ${naira(paid)} was received, and the hotel will refund it or complete your booking. We have alerted the team.`
    await col.updateOne({ _id: intent._id }, { $set: { status: 'failed', error } })
    await alertHotel('Paystack refund needed', [['Reference', intent._id], ['Guest', who], ['Amount', naira(paid)], ['Reason', reason], ['Refund error', msg]], 'The automatic refund failed. Refund this payment from the Paystack dashboard, or book the guest manually.')
    return { status: 'failed', kind: intent.kind, amount: paid, error }
  }
}

/** Picks up payments whose guest closed the page before the callback and no webhook arrived. */
export async function reconcilePending(maxAgeHours = 72) {
  if (payMode() === 'off') return { checked: 0, completed: 0 }
  const col = await intents()
  const now = Date.now()
  const list = await col
    .find({ status: { $in: ['pending', 'processing'] }, mode: { $ne: 'simulated' }, createdAt: { $gt: new Date(now - maxAgeHours * 3_600_000), $lt: new Date(now - 10 * 60_000) } })
    .limit(200)
    .toArray()
  let completed = 0
  for (const i of list) {
    try {
      const o = await fulfil(i._id)
      if (o.status === 'done' || o.status === 'refunded') completed++
    } catch (e) {
      console.error('[paystack] reconcile', i._id, (e as Error).message)
    }
  }
  return { checked: list.length, completed }
}

/** Public, non-secret description of how payments run, for the UI. */
export const paymentInfo = () => ({ mode: payMode() })
