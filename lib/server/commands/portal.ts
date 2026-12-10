import 'server-only'
import { z } from 'zod'
import { fmtDate, nightsBetween, nowISO, shift } from '../../dates'
import { naira } from '../../format'
import { withTaxes } from '../../pricing'
import { promoValid, quoteStay } from '../../rates'
import type { Guest, Payment, Promo, Reservation, RoomType, ServiceItem } from '../../types'
import { emails, sendMail } from '../mailer'
import { def, fail, type Ctx, findClash, folio, getRes, mustGet, recordPayments, typeLeft, isoDate } from './context'
import { createReservationCore, loadRateBook, newReservationSchema } from './reservations'

export const WEB_EXTRAS = {
  pickup: { label: 'Airport pickup (MMIA)', note: 'Driver meets you at arrivals with a name board', dept: 'Transport' as const },
  early: { label: 'Early check-in from 10:00', note: 'Room guaranteed ready on arrival', dept: 'Other' as const },
  breakfastInRoom: { label: 'Champagne & fruit on arrival', note: 'For birthdays, anniversaries and proposals', dept: 'Room service' as const },
}
export type WebExtra = keyof typeof WEB_EXTRAS

export async function webExtraPrices(ctx: Parameters<typeof loadRateBook>[0]) {
  const pickup = await ctx.tx.get<ServiceItem>('services', 'sv8')
  return { pickup: pickup?.price ?? 35000, early: ctx.settings.fees.earlyCheckin, breakfastInRoom: 85000 } as Record<WebExtra, number>
}

const webBookSchema = newReservationSchema
  .omit({ rate: true, payment: true, extras: true, source: true, roomId: true, agent: true, groupId: true })
  .extend({ extras: z.array(z.enum(['pickup', 'early', 'breakfastInRoom'])).max(3), pay: z.enum(['full', 'deposit']) })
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
  const total = withTaxes(quote.net + extrasNet, tax).total
  const dueNow = p.pay === 'full' ? total : withTaxes(quote.average + extrasNet, tax).total
  const notes = [p.notes, promo ? `Promo ${promo.code} (−${promo.percent}%)` : ''].filter(Boolean).join(' · ')
  return { quote, promo, extras, total, dueNow, notes }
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

const paystackPayment = z.object({ ref: z.string().min(6).max(80), amount: z.number().int().positive() })

export const portalCommands = {
  /** Checkout step 1 (read-only): validates a website booking and returns what Paystack must charge. */
  'web.checkout': def({
    internal: true,
    schema: webBookSchema,
    async run(ctx, p) {
      const type = await mustGet<RoomType>(ctx, 'roomTypes', p.typeId, 'Room type')
      if (nightsBetween(p.checkIn, p.checkOut) < 1) fail('Check-out must be at least one night after check-in.')
      if (p.adults + p.children > type.capacity + 1) fail(`${type.name} sleeps up to ${type.capacity} guests.`)
      if (!ctx.settings.ratePlans.find((r) => r.id === p.ratePlan)?.online) fail('That rate is not available online.')
      const { quote, total, dueNow } = await priceWebBooking(ctx, p)
      if (quote.closed.length) fail(`${type.name} is not available on ${quote.closed.map((d) => fmtDate(d)).join(', ')}.`)
      if (quote.minStayViolated) fail(`A minimum stay of ${quote.minStay} nights applies to these dates.`)
      if ((await typeLeft(ctx, p.typeId, p.checkIn, p.checkOut)) < 1) fail(`Sorry, ${type.name} has just sold out for those dates.`)
      if (dueNow <= 0) fail('This booking has nothing to pay online. Please call the hotel.')
      return { total, dueNow, typeName: type.name }
    },
  }),

  /** Checkout step 2: creates the booking once Paystack has confirmed the payment. Server-only. */
  'web.book': def({
    internal: true,
    schema: webBookSchema.extend({ payment: paystackPayment }),
    async run(ctx, { payment, ...p }) {
      const dup = await postedPayment(ctx, payment.ref)
      if (dup) {
        const res = await getRes(ctx, dup.resId)
        const { totals } = await folio(ctx, res.id)
        return { code: res.code, resId: res.id, paid: dup.amount, total: (await balanceDue(ctx, res)) + totals.paid, duplicate: true }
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

  /** Read-only: how much a guest can pay now (optionally capped, e.g. by a payment link). */
  'portal.balance': def({
    internal: true,
    schema: z.object({ resId: z.string(), cap: z.number().int().positive().optional() }),
    async run(ctx, { resId, cap }) {
      const res = await getRes(ctx, resId)
      if (res.status === 'cancelled' || res.status === 'no_show') fail('This booking is closed. Please contact the hotel.')
      const due = await balanceDue(ctx, res)
      const amount = Math.min(cap ?? due, due)
      if (amount <= 0) fail('Nothing to pay. This booking is fully paid.')
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      return { amount, code: res.code, first: g.firstName, email: g.email }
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
      // The money has left the guest's account: always post it, even if the booking changed meanwhile.
      await recordPayments(ctx, res, [{ method: 'Paystack', amount: payment.amount, ref: payment.ref }], 'web')
      const balance = await balanceDue(ctx, res)
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      if (g.email) {
        const mail = emails.paymentReceipt(ctx.settings.hotel, { first: g.firstName, code: res.code, amount: payment.amount, method: 'Paystack', ref: payment.ref, balance })
        ctx.after(() => sendMail({ to: g.email, ...mail }))
      }
      return { code: res.code, paid: payment.amount, balance }
    },
  }),

  'portal.cancel': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string() }),
    async run(ctx, { resId }) {
      const res = await getRes(ctx, resId)
      if (res.status !== 'confirmed') fail('This booking can no longer be cancelled online. Please call the hotel.')
      const hoursUntil = (new Date(`${res.checkIn}T${ctx.settings.hotel.checkInTime}:00+01:00`).getTime() - Date.now()) / 3_600_000
      const fee = hoursUntil < ctx.settings.cancellation.freeHours ? res.rate * ctx.settings.cancellation.feeNights : 0
      if (fee > 0) await ctx.tx.insert('charges', { id: `c_${Date.now()}`, resId, date: ctx.today, time: nowISO(), dept: 'Cancellation', desc: 'Late cancellation fee', amount: fee, by: 'web' })
      await ctx.tx.set('reservations', resId, { status: 'cancelled', cancelReason: 'Cancelled by guest online' })
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      ctx.log('Reservations', 'Booking cancelled', `${g.firstName} ${g.lastName} · cancelled online · ${fee ? `fee ${naira(fee)}` : 'no fee'}`, res.code, 'web')
      if (g.email) {
        const mail = emails.cancellation(ctx.settings.hotel, { first: g.firstName, code: res.code, fee })
        ctx.after(() => sendMail({ to: g.email, ...mail }))
      }
      if (ctx.settings.notifyEmail) {
        const mail = emails.hotelAlert(ctx.settings.hotel, 'Booking cancelled online', [['Booking', res.code], ['Guest', `${g.firstName} ${g.lastName}`], ['Arrival', fmtDate(res.checkIn, 'd MMM yyyy')], ['Fee', naira(fee)]])
        const to = ctx.settings.notifyEmail
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { fee }
    },
  }),

  'portal.changeDates': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string(), checkIn: isoDate, checkOut: isoDate }),
    async run(ctx, { resId, checkIn, checkOut }) {
      const res = await getRes(ctx, resId)
      if (res.status !== 'confirmed') fail('This booking can no longer be changed online.')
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
      await ctx.tx.set('reservations', resId, { checkIn, checkOut, roomId, rate: q.average })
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
