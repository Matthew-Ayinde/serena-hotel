import 'server-only'
import { z } from 'zod'
import { fmtDate, nightsBetween, nowISO, shift } from '../../dates'
import { naira } from '../../format'
import { arrivalAt, CHECKOUT_HOLD_MS, fmtDeadline, holdActive, holdDeadline, holdExpired, PAYMENT_GRACE_MS } from '../../holds'
import { withTaxes } from '../../pricing'
import { promoValid, quoteStay } from '../../rates'
import type { Guest, Payment, Promo, Reservation, RoomType, ServiceItem } from '../../types'
import { emails, sendMail } from '../mailer'
import { def, fail, type Ctx, findClash, folio, getRes, mustGet, portalUrl, projectedTotal, recordPayments, typeLeft, isoDate } from './context'
import { createReservationCore, holdPayUrl, loadRateBook, newReservationSchema } from './reservations'
import { stayTerms } from '../../policies'
import { env } from '../env'

/** Paid add-ons a guest can book online. Prices come from the Services catalogue (sv8, sv9). */
export const WEB_EXTRAS = {
  pickup: { label: 'Airport pickup', note: 'A driver meets you at the airport and brings you to the hotel', dept: 'Transport' as const, serviceId: 'sv8' },
  dropoff: { label: 'Airport drop-off', note: 'A driver takes you from the hotel to the airport', dept: 'Transport' as const, serviceId: 'sv9' },
}
export type WebExtra = keyof typeof WEB_EXTRAS
const WEB_EXTRA_IDS = Object.keys(WEB_EXTRAS) as [WebExtra, ...WebExtra[]]

export async function webExtraPrices(ctx: Parameters<typeof loadRateBook>[0]) {
  const [pickup, dropoff] = await Promise.all([ctx.tx.get<ServiceItem>('services', WEB_EXTRAS.pickup.serviceId), ctx.tx.get<ServiceItem>('services', WEB_EXTRAS.dropoff.serviceId)])
  return { pickup: pickup?.price ?? 35000, dropoff: dropoff?.price ?? pickup?.price ?? 35000 } as Record<WebExtra, number>
}

const webBookSchema = newReservationSchema
  .omit({ rate: true, payment: true, extras: true, source: true, roomId: true, agent: true, groupId: true })
  .extend({ extras: z.array(z.enum(WEB_EXTRA_IDS)).max(WEB_EXTRA_IDS.length) })
export type WebBookInput = z.infer<typeof webBookSchema>

/** Prices a website booking from the live rate book. Amounts are never taken from the browser. */
async function priceWebBooking(ctx: Ctx, p: WebBookInput) {
  const book = await loadRateBook(ctx)
  let promo: Promo | undefined
  if (p.promoCode) {
    promo = (await ctx.tx.get<Promo>('promos', p.promoCode.toUpperCase())) ?? undefined
    if (!promoValid(promo, ctx.today)) fail('That promo code is not valid.')
  }
  if (p.checkIn < ctx.today) fail('Choose a check-in date from today.')
  const quote = quoteStay(book, p.typeId, p.checkIn, p.checkOut, p.ratePlan, promo)
  const prices = await webExtraPrices(ctx)
  const extras = p.extras.map((k) => ({ dept: WEB_EXTRAS[k].dept, desc: WEB_EXTRAS[k].label, amount: prices[k] }))
  const extrasNet = extras.reduce((s, e) => s + e.amount, 0)
  const tax = { serviceRate: ctx.settings.serviceRate, vatRate: ctx.settings.vatRate, levyRate: ctx.settings.levyRate }
  // Online bookings are paid in full: there is no part-payment option.
  const total = withTaxes(quote.net + extrasNet, tax).total
  const notes = [p.notes, promo ? `Promo ${promo.code} (−${promo.percent}%)` : ''].filter(Boolean).join(' · ')
  return { quote, promo, extras, total, notes }
}

/** Everything a website booking must pass before money is taken or a room is held. */
async function validateWebBooking(ctx: Ctx, p: WebBookInput) {
  const type = await mustGet<RoomType>(ctx, 'roomTypes', p.typeId, 'Room type')
  if (nightsBetween(p.checkIn, p.checkOut) < 1) fail('Check-out must be at least one night after check-in.')
  if (p.adults + p.children > type.capacity) fail(`${type.name} sleeps up to ${type.capacity} guests.`)
  if (!ctx.settings.ratePlans.find((r) => r.id === p.ratePlan)?.online) fail('That rate is not available online.')
  const priced = await priceWebBooking(ctx, p)
  if (priced.quote.closed.length) fail(`${type.name} is not available on ${priced.quote.closed.map((d) => fmtDate(d)).join(', ')}.`)
  if (priced.quote.minStayViolated) fail(`A minimum stay of ${priced.quote.minStay} nights applies to these dates.`)
  if ((await typeLeft(ctx, p.typeId, p.checkIn, p.checkOut)) < 1) fail(`Sorry, ${type.name} has just sold out for those dates.`)
  return { type, ...priced }
}

/** Unpaid holds one email address may have open at once. Stops one person blocking the hotel. */
const MAX_HOLDS_PER_EMAIL = 2

async function guestIdsByEmail(ctx: Ctx, email: string) {
  const list = await ctx.tx.find<Guest>('guests', { email: email.trim().toLowerCase() }, { projection: { _id: 1 } })
  return list.map((g) => g.id)
}

/** What a guest still owes on a booking (projected for upcoming stays). */
async function balanceDue(ctx: Ctx, res: Reservation) {
  const f = await folio(ctx, res.id)
  if (res.status !== 'confirmed') return f.totals.balance
  const nights = nightsBetween(res.checkIn, res.checkOut)
  const net = f.charges.filter((c) => !c.void).reduce((s, c) => s + c.amount, 0) + res.rate * nights
  return withTaxes(net, { serviceRate: ctx.settings.serviceRate, vatRate: ctx.settings.vatRate, levyRate: ctx.settings.levyRate }).total - f.totals.paid
}

/** A Paystack reference already posted to a folio, if any. Guards against double posting. */
async function postedPayment(ctx: Ctx, ref: string) {
  const [p] = await ctx.tx.find<Payment>('payments', { ref, method: 'Paystack' }, { limit: 1 })
  return p
}

/**
 * Throws away a "pay now" checkout hold that was never paid: the booking, its extras, the guest
 * profile made for it and the promo use. It was never a real booking, so it leaves no trace.
 */
async function dropCheckoutHold(ctx: Ctx, res: Reservation) {
  for (const c of await ctx.tx.find<{ id: string }>('charges', { resId: res.id }, { projection: { _id: 1 } })) await ctx.tx.remove('charges', c.id)
  await ctx.tx.remove('reservations', res.id)
  if (res.promoCode) await ctx.tx.update('promos', { _id: res.promoCode as never }, { $inc: { uses: -1 } })
  if (res.hold?.newGuest && !(await ctx.tx.count('reservations', { guestId: res.guestId }))) await ctx.tx.remove('guests', res.guestId)
}

const paystackPayment = z.object({ ref: z.string().min(6).max(80), amount: z.number().int().positive() })

export const portalCommands = {
  /**
   * Checkout step 1: validates a website booking and holds the room while the guest pays, so two
   * guests can never pay for the same last room. The hold is silent and short (CHECKOUT_HOLD_MS);
   * it becomes the real booking when the payment lands, or is thrown away if it never does.
   */
  'web.checkout': def({
    internal: true,
    schema: webBookSchema,
    async run(ctx, p) {
      // Serialises every booking of this room type: a concurrent checkout conflicts, retries and re-counts.
      await ctx.tx.lock('roomTypes', p.typeId)
      // A guest who abandoned an earlier checkout and is trying again must not be blocked by their own hold.
      const ids = await guestIdsByEmail(ctx, p.guest.email)
      if (ids.length) {
        for (const old of await ctx.tx.find<Reservation>('reservations', { guestId: { $in: ids }, status: 'confirmed', 'hold.checkout': true })) {
          await ctx.tx.lock('reservations', old.id)
          if (!(await ctx.tx.count('payments', { resId: old.id }))) await dropCheckoutHold(ctx, old)
        }
      }
      const { type, total, notes, extras } = await validateWebBooking(ctx, p)
      if (total <= 0) fail('This booking has nothing to pay online. Please call the hotel.')
      const { reservation } = await createReservationCore(
        ctx,
        { ...p, source: 'Website', roomId: null, notes, extras },
        { web: true, hold: { until: new Date(Date.now() + CHECKOUT_HOLD_MS).toISOString(), deposit: total, checkout: true } },
      )
      return { total, dueNow: total, typeName: type.name, resId: reservation.id, code: reservation.code }
    },
  }),

  /**
   * "Reserve": holds the room without payment until a deadline. The reservation is guaranteed only
   * once it is paid in full; otherwise it is released automatically. Server-only.
   */
  'web.reserve': def({
    internal: true,
    schema: webBookSchema,
    async run(ctx, p) {
      const until = holdDeadline(Date.now(), p.checkIn, ctx.settings.hotel.checkInTime)
      if (!until) fail('Your arrival is too soon to reserve without paying. Please pay now to secure the room.')
      const ids = await guestIdsByEmail(ctx, p.guest.email)
      if (ids.length) {
        const open = await ctx.tx.count('reservations', { guestId: { $in: ids }, status: 'confirmed', 'hold.until': { $gt: new Date().toISOString() }, 'hold.checkout': { $ne: true } })
        if (open >= MAX_HOLDS_PER_EMAIL) fail(`You already have ${open} unpaid reservations. Please complete payment on one of them, or pay now for this booking.`)
      }
      await ctx.tx.lock('roomTypes', p.typeId)
      const { type, extras, total, notes } = await validateWebBooking(ctx, p)
      if (total <= 0) fail('This booking cannot be reserved online. Please call the hotel.')
      const { reservation, payUrl } = await createReservationCore(
        ctx,
        { ...p, source: 'Website', roomId: null, notes, extras },
        { web: true, hold: { until: until!.toISOString(), deposit: total } },
      )
      return { code: reservation.code, resId: reservation.id, typeName: type.name, total, until: until!.toISOString(), payUrl }
    },
  }),

  /**
   * Releases an unpaid hold whose deadline has passed. Idempotent; server-only (sweep, and an
   * abandoned checkout with `now`, which skips the deadline).
   */
  'hold.release': def({
    internal: true,
    schema: z.object({ resId: z.string(), now: z.boolean().optional() }),
    async run(ctx, { resId, now }) {
      await ctx.tx.lock('reservations', resId)
      const res = await ctx.tx.get<Reservation>('reservations', resId)
      if (!res?.hold || res.status !== 'confirmed') return { released: false }
      if (!now && new Date(res.hold.until).getTime() > Date.now()) return { released: false }
      // A guest who is in the middle of paying keeps the room until Paystack answers.
      const inFlight = await ctx.tx.count('payIntents', { resId, status: { $in: ['pending', 'processing'] }, abandonedAt: { $exists: false }, createdAt: { $gt: new Date(Date.now() - PAYMENT_GRACE_MS) } })
      if (inFlight) return { released: false, waiting: true }
      const paid = (await folio(ctx, resId)).totals.paid
      if (res.hold.checkout && paid === 0) {
        await dropCheckoutHold(ctx, res)
        return { released: true, dropped: true }
      }
      if (paid > 0) {
        // Something was paid (e.g. at the desk), just not the full amount: never cancel paid money silently.
        await ctx.tx.set('reservations', resId, {}, ['hold'])
        ctx.log('Reservations', 'Reservation hold ended', 'Deadline passed with a part payment on file · kept as a normal booking for staff to follow up', res.code, 'web')
        return { released: false, kept: true }
      }
      const expiredAt = new Date().toISOString()
      await ctx.tx.set('reservations', resId, { status: 'cancelled', cancelReason: 'Reservation expired: no payment received', hold: { ...res.hold, expiredAt } })
      const g = await ctx.tx.get<Guest>('guests', res.guestId)
      ctx.log('Reservations', 'Reservation expired', `${g ? `${g.firstName} ${g.lastName}` : 'Guest'} · not paid by ${fmtDeadline(res.hold.until)} · room released`, res.code, 'web')
      if (g?.email && /@/.test(g.email)) {
        const type = await ctx.tx.get<RoomType>('roomTypes', res.typeId)
        const mail = emails.holdExpired(ctx.settings.hotel, { first: g.firstName, code: res.code, typeName: type?.name ?? 'room', checkIn: res.checkIn, checkOut: res.checkOut, bookUrl: `${env.siteUrl}/book?in=${res.checkIn}&out=${res.checkOut}&type=${res.typeId}` })
        const to = g.email
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { released: true }
    },
  }),

  /** Sends the one "time is running out" reminder for a hold. Server-only (sweep). */
  'hold.remind': def({
    internal: true,
    schema: z.object({ resId: z.string() }),
    async run(ctx, { resId }) {
      const res = await getRes(ctx, resId)
      if (!res.hold || res.hold.reminded || !holdActive(res)) return { sent: false }
      await ctx.tx.set('reservations', resId, { 'hold.reminded': true })
      const g = await ctx.tx.get<Guest>('guests', res.guestId)
      if (!g?.email || !/@/.test(g.email)) return { sent: false }
      const type = await ctx.tx.get<RoomType>('roomTypes', res.typeId)
      const mail = emails.holdReminder(ctx.settings.hotel, { first: g.firstName, code: res.code, typeName: type?.name ?? 'room', checkIn: res.checkIn, until: res.hold.until, total: await projectedTotal(ctx, res), payUrl: await holdPayUrl(res.id) })
      const to = g.email
      ctx.after(() => sendMail({ to, ...mail }))
      return { sent: true }
    },
  }),

  /** Checkout step 2: creates the booking once Paystack has confirmed the payment. Server-only. */
  'web.book': def({
    internal: true,
    schema: webBookSchema.extend({ payment: paystackPayment, resId: z.string().optional() }),
    async run(ctx, { payment, resId, ...p }) {
      const dup = await postedPayment(ctx, payment.ref)
      if (dup) {
        const res = await getRes(ctx, dup.resId)
        const { totals } = await folio(ctx, res.id)
        return { code: res.code, resId: res.id, paid: dup.amount, total: (await balanceDue(ctx, res)) + totals.paid, duplicate: true }
      }
      // The usual case: the room was held for this checkout, so the payment turns the hold into the booking.
      if (resId) {
        await ctx.tx.lock('reservations', resId)
        const held = await ctx.tx.get<Reservation>('reservations', resId)
        if (held && held.status === 'confirmed') {
          await recordPayments(ctx, held, [{ method: 'Paystack', amount: payment.amount, ref: payment.ref }], 'web')
          const { totals } = await folio(ctx, held.id)
          return { code: held.code, resId: held.id, paid: payment.amount, total: (await balanceDue(ctx, held)) + totals.paid }
        }
        // The hold was released before the money arrived: book afresh if the room is still free,
        // otherwise this fails and the payment is refunded.
      }
      const { extras, total, notes } = await priceWebBooking(ctx, p)
      const { reservation } = await createReservationCore(
        ctx,
        { ...p, source: 'Website', roomId: null, notes, extras, payment: { method: 'Paystack', amount: payment.amount, ref: payment.ref } },
        { web: true },
      )
      return { code: reservation.code, total, paid: payment.amount, resId: reservation.id }
    },
  }),

  /** Read-only: how much a guest can pay now (optionally capped, e.g. by a payment link). Always the full balance. */
  'portal.balance': def({
    internal: true,
    schema: z.object({ resId: z.string(), cap: z.number().int().positive().optional() }),
    async run(ctx, { resId, cap }) {
      const res = await getRes(ctx, resId)
      if (holdExpired(res)) fail('This reservation expired because payment was not received in time, and the room has been released. Please make a new booking.')
      if (res.status === 'cancelled' || res.status === 'no_show') fail('This booking is closed. Please contact the hotel.')
      const due = await balanceDue(ctx, res)
      const amount = Math.min(cap ?? due, due)
      // A hold whose deadline has just passed but has not been released yet still counts: the room is still theirs.
      const held = !!res.hold && res.status === 'confirmed'
      if (amount <= 0) fail('Nothing to pay. This booking is fully paid.')
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      return { amount, due, code: res.code, first: g.firstName, email: g.email, hold: held ? { until: res.hold!.until } : undefined }
    },
  }),

  /** Posts a Paystack payment that has been verified with Paystack. Server-only. */
  'portal.recordPayment': def({
    internal: true,
    schema: z.object({ resId: z.string() }).extend({ payment: paystackPayment }),
    async run(ctx, { resId, payment }) {
      const res = await getRes(ctx, resId)
      const dup = await postedPayment(ctx, payment.ref)
      if (dup) return { code: res.code, paid: dup.amount, balance: await balanceDue(ctx, res), duplicate: true }
      if (holdExpired(res)) {
        // Paid just after the deadline: give the guest the room back if it is still free, otherwise
        // fail so the payment is refunded automatically.
        await ctx.tx.lock('roomTypes', res.typeId)
        if (res.checkIn < ctx.today || (await typeLeft(ctx, res.typeId, res.checkIn, res.checkOut, res.id)) < 1) fail('Your reservation expired before the payment arrived and the room has since been taken.')
        let roomId = res.roomId
        if (roomId && (await findClash(ctx, roomId, res.checkIn, res.checkOut, res.id))) roomId = null
        await ctx.tx.set('reservations', res.id, { status: 'confirmed', roomId, 'hold.until': new Date(Date.now() + 60_000).toISOString() }, ['cancelReason', 'hold.expiredAt'])
        res.status = 'confirmed'
        res.roomId = roomId
        res.cancelReason = undefined
        res.hold = { until: new Date(Date.now() + 60_000).toISOString(), deposit: res.hold!.deposit }
        ctx.log('Reservations', 'Reservation reinstated', 'Payment arrived just after the deadline and the room was still free', res.code, 'web')
      }
      // The money has left the guest's account: always post it, even if the booking changed meanwhile.
      const wasHeld = !!res.hold
      await recordPayments(ctx, res, [{ method: 'Paystack', amount: payment.amount, ref: payment.ref }], 'web')
      const secured = wasHeld && !res.hold
      const balance = await balanceDue(ctx, res)
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      // Securing a hold sends the full booking confirmation (which shows the payment), so skip the receipt.
      if (g.email && !secured) {
        const mail = emails.paymentReceipt(ctx.settings.hotel, { first: g.firstName, code: res.code, amount: payment.amount, method: 'Paystack', ref: payment.ref, balance })
        ctx.after(() => sendMail({ to: g.email, ...mail }))
      }
      return { code: res.code, paid: payment.amount, balance, total: balance + (await folio(ctx, res.id)).totals.paid, secured }
    },
  }),

  /**
   * Guest cancels online. An unpaid reservation is simply released. A paid booking is
   * non-refundable: before check-in time the guest is offered a date change instead (the portal
   * shows it first); cancelling anyway forfeits the payment. After check-in time it is a no-show.
   */
  'portal.cancel': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string() }),
    async run(ctx, { resId }) {
      const res = await getRes(ctx, resId)
      if (res.status !== 'confirmed') fail('This booking can no longer be cancelled online. Please call the hotel.')
      const terms = stayTerms(res, ctx.settings.hotel.checkInTime)
      const paid = (await folio(ctx, resId)).totals.paid
      const unpaid = terms.stage === 'unpaid' && paid === 0
      const noShow = terms.stage === 'closed'
      const reason = unpaid ? 'Unpaid reservation cancelled by guest online' : noShow ? 'Cancelled by guest online after check-in time (no-show): payment not refundable' : 'Cancelled by guest online: payment not refundable'
      await ctx.tx.set('reservations', resId, { status: 'cancelled', cancelReason: reason })
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      const retained = unpaid ? 0 : paid
      ctx.log('Reservations', 'Booking cancelled', `${g.firstName} ${g.lastName} · cancelled online · ${retained ? `${naira(retained)} retained (non-refundable)` : 'nothing paid'}`, res.code, 'web')
      if (g.email) {
        const mail = emails.cancellation(ctx.settings.hotel, { first: g.firstName, code: res.code, retained, noShow })
        ctx.after(() => sendMail({ to: g.email, ...mail }))
      }
      if (ctx.settings.notifyEmail) {
        const mail = emails.hotelAlert(ctx.settings.hotel, 'Booking cancelled online', [['Booking', res.code], ['Guest', `${g.firstName} ${g.lastName}`], ['Arrival', fmtDate(res.checkIn, 'd MMM yyyy')], ['Paid (retained)', naira(retained)], ['Policy', noShow ? 'After check-in time: no-show' : unpaid ? 'Unpaid reservation' : 'Non-refundable']])
        const to = ctx.settings.notifyEmail
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { retained, noShow }
    },
  }),

  /** Moves a stay to other dates, subject to availability and the cancellation policy. */
  'portal.changeDates': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string(), checkIn: isoDate, checkOut: isoDate }),
    async run(ctx, { resId, checkIn, checkOut }) {
      const res = await getRes(ctx, resId)
      if (res.status !== 'confirmed') fail('This booking can no longer be changed online.')
      const terms = stayTerms(res, ctx.settings.hotel.checkInTime)
      if (!terms.canMove) fail(terms.reason ?? 'This booking can no longer be moved online. Please call the hotel.')
      if (checkIn < ctx.today) fail('Choose dates from today.')
      if (nightsBetween(checkIn, checkOut) < 1) fail('Check-out must be after check-in.')
      await ctx.tx.lock('roomTypes', res.typeId)
      if ((await typeLeft(ctx, res.typeId, checkIn, checkOut, resId)) < 1) fail('Sorry, that room type is full for those dates.')
      let roomId = res.roomId
      if (roomId && (await findClash(ctx, roomId, checkIn, checkOut, resId))) roomId = null
      const book = await loadRateBook(ctx)
      const promo = res.promoCode ? ((await ctx.tx.get<Promo>('promos', res.promoCode)) ?? undefined) : undefined
      const q = quoteStay(book, res.typeId, checkIn, checkOut, res.ratePlan, promo)
      if (q.closed.length) fail(`Not available on ${q.closed.map((d) => fmtDate(d)).join(', ')}.`)
      if (q.minStayViolated) fail(`A minimum stay of ${q.minStay} nights applies.`)
      let hold = res.hold && holdActive(res) ? { ...res.hold, until: new Date(Math.min(new Date(res.hold.until).getTime(), arrivalAt(checkIn, ctx.settings.hotel.checkInTime).getTime())).toISOString() } : undefined
      if (hold && new Date(hold.until).getTime() <= Date.now()) fail('Those dates start before your payment deadline. Please complete your payment first, then change your dates.')
      if (hold) {
        // The amount needed to secure a reservation is the full stay total, so it follows the new price.
        const moved = { ...res, checkIn, checkOut, rate: q.average }
        hold = { ...hold, deposit: await projectedTotal(ctx, moved) }
      }
      await ctx.tx.set('reservations', resId, { checkIn, checkOut, roomId, rate: q.average, ...(hold ? { hold } : {}) })
      ctx.log('Reservations', 'Reservation amended', `Guest changed dates online: ${fmtDate(res.checkIn)} – ${fmtDate(res.checkOut)} → ${fmtDate(checkIn)} – ${fmtDate(checkOut)} · ${naira(q.average)}/night${roomId ? '' : ' · room unassigned'}`, res.code, 'web')
      return { rate: q.average }
    },
  }),

  'portal.precheckin': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string(), eta: z.string().max(5), idType: z.string().max(40), idNumber: z.string().min(4).max(40), requests: z.string().max(600).optional(), pickup: z.boolean().optional() }),
    async run(ctx, p) {
      const res = await getRes(ctx, p.resId)
      if (res.status !== 'confirmed') fail('Online check-in is only for upcoming stays.')
      if (res.checkIn > shift(ctx.today, 7)) fail('Online check-in opens 7 days before arrival.')
      if (holdActive(res)) fail('Please complete your payment first. Online check-in opens once your reservation is secured.')
      await ctx.tx.set('reservations', p.resId, { eta: p.eta, preCheckIn: { at: nowISO(), eta: p.eta, idType: p.idType, idNumber: p.idNumber, requests: p.requests } })
      await ctx.tx.set('guests', res.guestId, { idType: p.idType, idNumber: p.idNumber })
      if (p.pickup) {
        const prices = await webExtraPrices(ctx)
        await ctx.tx.insert('charges', { id: `c_${Date.now()}`, resId: p.resId, date: res.checkIn, time: nowISO(), dept: 'Transport', desc: WEB_EXTRAS.pickup.label, amount: prices.pickup, by: 'web' })
      }
      if (p.requests) await ctx.tx.insert('requests', { id: `rq_${Date.now()}`, resId: p.resId, guestName: 'Online check-in', kind: 'Request', dept: 'Front desk', text: p.requests, status: 'open', priority: 'normal', createdAt: nowISO(), createdBy: 'web' })
      ctx.log('Front desk', 'Online check-in', `ETA ${p.eta} · ${p.idType} on file${p.pickup ? ' · airport pickup added' : ''}${p.requests ? ' · requests noted' : ''}`, res.code, 'web')
    },
  }),

  'web.feedback': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string(), overall: z.number().int().min(1).max(5), cleanliness: z.number().int().min(1).max(5), service: z.number().int().min(1).max(5), food: z.number().int().min(1).max(5), comment: z.string().max(2000).optional() }),
    async run(ctx, p) {
      const res = await getRes(ctx, p.resId)
      const existing = await ctx.tx.find('surveys', { resId: p.resId }, { limit: 1 })
      if (existing.length) fail('Thank you — we already have your feedback for this stay.')
      const g = await ctx.tx.get<Guest>('guests', res.guestId)
      await ctx.tx.insert('surveys', { id: `sv_${Date.now()}`, ...p, guestName: g ? `${g.firstName} ${g.lastName}` : 'Guest', at: nowISO() })
      if (p.overall <= 3) {
        await ctx.tx.insert('requests', { id: `rq_${Date.now()}`, resId: p.resId, guestName: g ? `${g.firstName} ${g.lastName}` : 'Guest', kind: 'Complaint', dept: 'Front desk', text: `Post-stay survey ${p.overall}/5: ${p.comment || 'no comment'}`, status: 'open', priority: 'high', createdAt: nowISO(), createdBy: 'web' })
      }
      ctx.log('Guests', 'Survey received', `${res.code} · overall ${p.overall}/5${p.comment ? ` · “${p.comment.slice(0, 80)}”` : ''}`, res.code, 'web')
    },
  }),
}
