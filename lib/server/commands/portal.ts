import 'server-only'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { fmtDate, nightsBetween, nowISO, shift } from '../../dates'
import { naira } from '../../format'
import { withTaxes } from '../../pricing'
import { promoValid, quoteStay } from '../../rates'
import type { Guest, Promo, Reservation, ServiceItem } from '../../types'
import { emails, sendMail } from '../mailer'
import { def, fail, findClash, folio, getRes, mustGet, recordPayments, typeLeft, isoDate } from './context'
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

const pspRef = () => `PSK-T${String(randomInt(10_000_000, 99_999_999))}`

export const portalCommands = {
  /** Public booking engine. Prices and amounts are always computed here, never taken from the browser. */
  'web.book': def({
    roles: ['manager'],
    schema: newReservationSchema.omit({ rate: true, payment: true, extras: true, source: true, roomId: true, agent: true, groupId: true }).extend({ extras: z.array(z.enum(['pickup', 'early', 'breakfastInRoom'])).max(3), pay: z.enum(['full', 'deposit']) }),
    async run(ctx, p) {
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
      const taxes = { serviceRate: ctx.settings.serviceRate, vatRate: ctx.settings.vatRate, levyRate: ctx.settings.levyRate }
      const total = withTaxes(quote.net + extrasNet, taxes).total
      const dueNow = p.pay === 'full' ? total : withTaxes(quote.average + extrasNet, taxes).total
      const notes = [p.notes, promo ? `Promo ${promo.code} (−${promo.percent}%)` : ''].filter(Boolean).join(' · ')
      const { reservation } = await createReservationCore(
        ctx,
        { ...p, source: 'Website', roomId: null, notes, extras, payment: { method: 'Paystack', amount: dueNow, ref: pspRef() } },
        { web: true },
      )
      return { code: reservation.code, total, paid: dueNow, resId: reservation.id }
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

  'portal.pay': def({
    roles: ['manager'],
    schema: z.object({ resId: z.string(), amount: z.number().int().positive().optional() }),
    async run(ctx, { resId, amount }) {
      const res = await getRes(ctx, resId)
      if (res.status === 'cancelled' || res.status === 'no_show') fail('This booking is closed.')
      const f = await folio(ctx, resId)
      let due = f.totals.balance
      if (res.status === 'confirmed') {
        const nights = nightsBetween(res.checkIn, res.checkOut)
        const net = f.charges.filter((c) => !c.void).reduce((s, c) => s + c.amount, 0) + res.rate * nights
        due = withTaxes(net, { serviceRate: ctx.settings.serviceRate, vatRate: ctx.settings.vatRate, levyRate: ctx.settings.levyRate }).total - f.totals.paid
      }
      const pay = Math.min(amount ?? due, due)
      if (pay <= 0) fail('Nothing to pay. Your booking is fully paid.')
      await recordPayments(ctx, res as Reservation, [{ method: 'Paystack', amount: pay, ref: pspRef() }], 'web')
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      if (g.email) {
        const mail = emails.paymentReceipt(ctx.settings.hotel, { first: g.firstName, code: res.code, amount: pay, method: 'Paystack', balance: due - pay })
        ctx.after(() => sendMail({ to: g.email, ...mail }))
      }
      return { paid: pay, balance: due - pay }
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
