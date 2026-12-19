import 'server-only'
import { z } from 'zod'
import { fmtDate, nowISO } from '../../dates'
import { naira, plural } from '../../format'
import type { Charge, Dept, Guest, Payment, Reservation, Room } from '../../types'
import { managerByPin, signLink } from '../auth'
import { newId } from '../db'
import { env } from '../env'
import { emails, sendMail } from '../mailer'
import { invoiceHtml } from '../invoice'
import {
  conflictMessage,
  def,
  fail,
  findClash,
  folio,
  getRes,
  guestName,
  isManager,
  mustGet,
  paymentSchema,
  pendingNights,
  postRoomNight,
  recordPayments,
  roomNo,
  type Ctx,
} from './context'

/** Resolves who approves a sensitive action: the manager themself, or a manager's personal PIN. */
async function approver(ctx: Ctx, needsApproval: boolean, pin: string | undefined) {
  if (isManager(ctx) || !needsApproval) return ctx.user.id
  if (!pin) fail('A manager PIN is required.')
  const m = await managerByPin(pin!)
  if (!m) fail('Incorrect manager PIN. Nothing was changed.')
  return m!.id
}

export const frontdeskCommands = {
  'reservation.checkIn': def({
    screens: ['front-desk'],
    schema: z.object({
      id: z.string(),
      roomId: z.string(),
      idType: z.string().min(2).max(40),
      idNumber: z.string().min(4).max(40),
      idFile: z.string().max(500).optional(),
      signature: z.string().max(400_000),
      keyCards: z.number().int().min(0).max(6).default(1),
      payment: paymentSchema.optional(),
    }),
    async run(ctx, p) {
      const res = await getRes(ctx, p.id)
      if (res.status !== 'confirmed') fail('Only confirmed bookings can be checked in.')
      if (res.checkIn > ctx.today) fail(`This booking arrives on ${fmtDate(res.checkIn, 'd MMM yyyy')}.`)
      const room = await mustGet<Room>(ctx, 'rooms', p.roomId, 'Room')
      if (room.active === false || !room.typeId) fail('This room is not in service.')
      if (room.hk === 'ooo') fail(`Room ${room.number} is out of order.`)
      await ctx.tx.lock('rooms', room.id)
      const clash = await findClash(ctx, room.id, res.checkIn < ctx.today ? ctx.today : res.checkIn, res.checkOut, res.id)
      if (clash) fail(await conflictMessage(ctx, room.id, clash))
      const guest = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      if (guest.blacklist && !isManager(ctx)) fail(`${guest.firstName} ${guest.lastName} is blacklisted. A manager must approve this check-in.`)
      await ctx.tx.set('reservations', res.id, {
        status: 'checked_in',
        roomId: room.id,
        typeId: room.typeId,
        checkedInAt: nowISO(),
        signature: p.signature || undefined,
        idFile: p.idFile,
        requestedCards: p.keyCards, keyCards: 0,
        // A late arrival (after the arrival date) starts the stay today.
        ...(res.checkIn < ctx.today ? { checkIn: ctx.today } : {}),
      })
      await ctx.tx.set('guests', guest.id, { idType: p.idType, idNumber: p.idNumber })
      ctx.log('Front desk', 'Check-in', `${guest.firstName} ${guest.lastName} checked in to Room ${room.number} · ID ${p.idType} verified · signature captured · ${plural(p.keyCards, 'key card')} requested for CardLock`, res.code)
      if (p.payment && p.payment.amount > 0) await recordPayments(ctx, res, [p.payment])
      return { room: room.number }
    },
  }),

  'reservation.checkOut': def({
    screens: ['front-desk', 'folio'],
    schema: z.object({ id: z.string(), emailInvoice: z.boolean().default(true), cardReturn: z.enum(['returned', 'follow-up', 'none']).default('follow-up') }),
    async run(ctx, { id, emailInvoice, cardReturn }) {
      const res = await getRes(ctx, id)
      if (res.status !== 'checked_in') fail('Only in-house guests can be checked out.')
      for (const night of pendingNights(res, ctx.today)) await postRoomNight(ctx, res, night)
      const f = await folio(ctx, id)
      if (f.totals.balance > 0) fail(`Outstanding balance of ${naira(f.totals.balance)} must be settled first.`)
      const invoiceNo = `INV-${String(await ctx.tx.counter('invoice', 8851)).padStart(6, '0')}`
      const set: Partial<Reservation> = { status: 'checked_out', cardReturn, checkedOutAt: nowISO(), invoiceNo }
      if (res.checkOut > ctx.today) set.checkOut = ctx.today
      await ctx.tx.set('reservations', id, set)
      const no = await roomNo(ctx, res.roomId)
      if (res.roomId) {
        const room = await ctx.tx.get<Room>('rooms', res.roomId)
        if (room && room.hk !== 'ooo') await ctx.tx.set('rooms', res.roomId, { hk: 'dirty' })
        await ctx.tx.insert('tasks', { id: newId('t_'), roomId: res.roomId, type: 'Departure clean', assignee: 'u-hk', status: 'todo', date: ctx.today, createdAt: nowISO(), note: 'Guest just checked out.' })
      }
      const guest = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      const points = Math.floor((f.totals.total / 1000) * ctx.settings.loyalty.pointsPerThousand)
      await ctx.tx.set('guests', guest.id, { stays: guest.stays + 1, loyaltyPoints: (guest.loyaltyPoints ?? 0) + points, spend: (guest.spend ?? 0) + f.totals.total })
      const name = `${guest.firstName} ${guest.lastName}`
      ctx.log('Front desk', 'Check-out', `${name} checked out of Room ${no} · invoice ${invoiceNo} · ${points} loyalty points · room sent to housekeeping - card return: ${cardReturn}`, res.code)
      if (guest.email && /@/.test(guest.email) && !guest.anonymised) {
        const to = guest.email
        if (emailInvoice) {
          const html = invoiceHtml(ctx.settings, { ...res, ...set } as Reservation, guest, no, f.charges, f.payments)
          const mail = emails.invoice(ctx.settings.hotel, { first: guest.firstName, invoiceNo, html, total: f.totals.total })
          ctx.after(() => sendMail({ to, ...mail }))
        }
        const token = await signLink({ kind: 'survey', resId: id })
        const survey = emails.survey(ctx.settings.hotel, { first: guest.firstName, link: `${env.siteUrl}/feedback/${token}` })
        ctx.after(() => sendMail({ to, ...survey }))
        await ctx.tx.set('reservations', id, { surveySent: true })
      }
      return { invoiceNo }
    },
  }),

  'reservation.emailInvoice': def({
    screens: ['front-desk', 'folio'],
    schema: z.object({ id: z.string(), to: z.string().email().optional() }),
    async run(ctx, { id, to }) {
      const res = await getRes(ctx, id)
      const guest = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      const email = to || guest.email
      if (!email || !/@/.test(email)) fail('No email address for this guest.')
      const f = await folio(ctx, id)
      const html = invoiceHtml(ctx.settings, res, guest, await roomNo(ctx, res.roomId), f.charges, f.payments)
      const mail = emails.invoice(ctx.settings.hotel, { first: guest.firstName, invoiceNo: res.invoiceNo ?? `Pro-forma ${res.code}`, html, total: f.totals.total })
      ctx.after(() => sendMail({ to: email, ...mail }))
      ctx.log('Billing', 'Invoice emailed', `${res.invoiceNo ?? 'Pro-forma'} to ${email}`, res.code)
    },
  }),

  'reservation.resolveCardReturn': def({
    screens: ['front-desk'],
    schema: z.object({ id: z.string(), outcome: z.enum(['returned', 'loss-reported']) }),
    async run(ctx, { id, outcome }) {
      const res = await getRes(ctx, id)
      if (res.status !== 'checked_out' || res.cardReturn !== 'follow-up') fail('This card follow-up is no longer open.')
      await ctx.tx.set('reservations', id, { cardReturn: outcome })
      ctx.log('Front desk', 'Card return follow-up', `Room ${await roomNo(ctx, res.roomId)} - ${outcome} (staff confirmation)`, res.code)
    },
  }),

  'reservation.recordCard': def({
    screens: ['front-desk'],
    schema: z.object({ id: z.string(), roomId: z.string(), revision: z.number().int().nonnegative(), expected: z.number().int().nonnegative() }),
    async run(ctx, { id, roomId, revision, expected }) {
      const res = await getRes(ctx, id)
      if (res.status !== 'checked_in' || res.roomId !== roomId || (res.cardRevision ?? 0) !== revision) fail('Refresh the stay before recording a card.')
      if ((res.keyCards ?? 0) !== expected) fail('The card count changed. Refresh this stay.')
      await ctx.tx.set('reservations', id, {
        keyCards: expected + 1,
        cardsForCurrentStayDetails: (res.cardsForCurrentStayDetails ?? 0) + 1,
      })
      ctx.log('Front desk', 'CardLock issue confirmed by staff', `Room ${await roomNo(ctx, roomId)} - departure ${res.checkOut} - card ${expected + 1}`, res.code)
    },
  }),

  'folio.addCharge': def({
    screens: ['folio', 'front-desk', 'pos', 'services'],
    schema: z.object({ resId: z.string(), dept: z.string(), desc: z.string().max(140), amount: z.number().int().positive().max(100_000_000) }),
    async run(ctx, p) {
      const res = await getRes(ctx, p.resId)
      if (res.status !== 'checked_in' && res.status !== 'confirmed') fail('Charges can only be posted to open stays.')
      const desc = p.desc.trim() || p.dept
      await ctx.tx.insert('charges', { id: newId('c_'), resId: res.id, date: ctx.today, time: nowISO(), dept: p.dept as Dept, desc, amount: p.amount, by: ctx.user.id } satisfies Charge)
      ctx.log('Billing', 'Charge posted', `${p.dept}: ${desc} ${naira(p.amount)} · ${await guestName(ctx, res.guestId)}`, res.code)
    },
  }),

  'folio.discount': def({
    screens: ['folio', 'front-desk'],
    schema: z.object({ resId: z.string(), amount: z.number().int().positive(), reason: z.string().min(3).max(140), pin: z.string().optional() }),
    async run(ctx, p) {
      const res = await getRes(ctx, p.resId)
      if (res.status === 'checked_out' || res.status === 'cancelled') fail('This folio is closed.')
      const by = await approver(ctx, ctx.settings.approvals.discountNeedsApproval, p.pin)
      await ctx.tx.insert('charges', { id: newId('c_'), resId: res.id, date: ctx.today, time: nowISO(), dept: 'Discount', desc: `Discount · ${p.reason}`, amount: -p.amount, by: ctx.user.id, ref: by !== ctx.user.id ? `approved:${by}` : undefined } satisfies Charge)
      ctx.log('Billing', 'Discount applied', `${naira(p.amount)} off · ${p.reason}${by !== ctx.user.id ? ' · approved by manager PIN' : ''}`, res.code)
    },
  }),

  'folio.void': def({
    screens: ['folio', 'front-desk'],
    schema: z.object({ chargeId: z.string(), reason: z.string().min(3).max(140), pin: z.string().optional() }),
    async run(ctx, { chargeId, reason, pin }) {
      const charge = await mustGet<Charge>(ctx, 'charges', chargeId, 'Charge')
      if (charge.void) fail('This charge is already void.')
      const res = await getRes(ctx, charge.resId)
      if (res.status === 'checked_out') fail('The folio is closed. Issue a refund instead.')
      const approvedBy = await approver(ctx, ctx.settings.approvals.voidNeedsApproval, pin)
      await ctx.tx.set('charges', chargeId, { void: { reason, by: ctx.user.id, approvedBy, at: nowISO() } })
      if (charge.dept === 'Room') {
        await ctx.tx.set('reservations', res.id, { postedNights: res.postedNights.filter((n) => n !== charge.date) })
      }
      ctx.log('Billing', 'Charge voided', `${charge.desc} ${naira(charge.amount)} · reason: ${reason}${approvedBy !== ctx.user.id ? ` · approved by manager PIN` : ''}`, res.code)
    },
  }),

  'folio.pay': def({
    screens: ['folio', 'front-desk'],
    schema: z.object({ resId: z.string(), items: z.array(paymentSchema).min(1).max(6), emailReceipt: z.boolean().optional() }),
    async run(ctx, { resId, items, emailReceipt }) {
      const res = await getRes(ctx, resId)
      if (res.status === 'cancelled' && !items.length) fail('Booking is cancelled.')
      const total = await recordPayments(ctx, res, items)
      if (!total) fail('Enter an amount.')
      const guest = await ctx.tx.get<Guest>('guests', res.guestId)
      if (emailReceipt !== false && guest?.email && /@/.test(guest.email)) {
        const f = await folio(ctx, resId)
        const mail = emails.paymentReceipt(ctx.settings.hotel, { first: guest.firstName, code: res.code, amount: total, method: items.filter((i) => i.amount > 0).map((i) => i.method).join(' + '), ref: items[0]?.ref, balance: f.totals.balance })
        const to = guest.email
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { total }
    },
  }),

  'folio.refund': def({
    screens: ['folio', 'front-desk'],
    schema: z.object({ resId: z.string(), amount: z.number().int().positive(), method: paymentSchema.shape.method, reason: z.string().min(3).max(140), ref: z.string().max(80).optional(), pin: z.string().optional() }),
    async run(ctx, p) {
      const res = await getRes(ctx, p.resId)
      const f = await folio(ctx, p.resId)
      const credit = -f.totals.balance
      if (p.amount > Math.max(credit, 0) && !(res.status === 'cancelled' || res.status === 'no_show')) fail(`Refund is larger than the guest's credit (${naira(Math.max(credit, 0))}).`)
      if (p.amount > f.totals.paid) fail('Refund is larger than the payments received.')
      const approvedBy = await approver(ctx, ctx.settings.approvals.refundNeedsApproval, p.pin)
      await ctx.tx.insert('payments', { id: newId('p_'), resId: res.id, time: nowISO(), date: ctx.today, method: p.method, amount: -p.amount, ref: p.ref, by: ctx.user.id, refund: { reason: p.reason, approvedBy } } satisfies Payment)
      ctx.log('Billing', 'Refund issued', `${naira(p.amount)} by ${p.method} · ${p.reason}${approvedBy !== ctx.user.id ? ' · approved by manager PIN' : ''} · ${await guestName(ctx, res.guestId)}`, res.code)
    },
  }),

  'folio.transfer': def({
    screens: ['folio', 'front-desk'],
    schema: z.object({ chargeId: z.string(), toResId: z.string() }),
    async run(ctx, { chargeId, toResId }) {
      const charge = await mustGet<Charge>(ctx, 'charges', chargeId, 'Charge')
      if (charge.void || charge.dept === 'Room') fail('Only extra charges can be moved to another folio.')
      const from = await getRes(ctx, charge.resId)
      const to = await getRes(ctx, toResId)
      if (to.status !== 'checked_in') fail('Charges can only move to an in-house guest.')
      await ctx.tx.set('charges', chargeId, { resId: toResId, desc: `${charge.desc} (from ${from.code})` })
      ctx.log('Billing', 'Charge transferred', `${charge.desc} ${naira(charge.amount)} · ${from.code} → ${to.code}`, to.code)
    },
  }),

  'shift.open': def({
    screens: ['front-desk', 'pos', 'folio'],
    schema: z.object({ float: z.number().int().min(0).max(10_000_000) }),
    async run(ctx, { float }) {
      const open = await ctx.tx.find('shifts', { userId: ctx.user.id, closedAt: { $exists: false } }, { limit: 1 })
      if (open.length) fail('You already have an open cashier shift.')
      await ctx.tx.insert('shifts', { id: newId('sh_'), userId: ctx.user.id, openedAt: nowISO(), float })
      ctx.log('Billing', 'Cashier shift opened', `Float ${naira(float)}`)
    },
  }),

  'shift.close': def({
    screens: ['front-desk', 'pos', 'folio'],
    schema: z.object({ counted: z.number().int().min(0), note: z.string().max(300).optional() }),
    async run(ctx, { counted, note }) {
      const [shift] = await ctx.tx.find<{ id: string; float: number; openedAt: string }>('shifts', { userId: ctx.user.id, closedAt: { $exists: false } }, { limit: 1 })
      if (!shift) fail('No open shift.')
      const cashPayments = await ctx.tx.find<Payment>('payments', { shiftId: shift!.id, method: 'Cash' })
      const cashTickets = await ctx.tx.find<{ payments?: { method: string; amount: number }[] }>('tickets', { by: ctx.user.id, closedAt: { $gte: shift!.openedAt }, status: 'settled' })
      const posCash = cashTickets.reduce((s, t) => s + (t.payments ?? []).filter((p) => p.method === 'Cash').reduce((a, p) => a + p.amount, 0), 0)
      const expected = shift!.float + cashPayments.reduce((s, p) => s + p.amount, 0) + posCash
      const variance = counted - expected
      await ctx.tx.set('shifts', shift!.id, { closedAt: nowISO(), counted, expectedCash: expected, variance, note })
      ctx.log('Billing', 'Cashier shift closed', `Expected ${naira(expected)} · counted ${naira(counted)} · ${variance === 0 ? 'balanced' : `variance ${naira(variance)}`}`)
      if (variance !== 0 && ctx.settings.notifyEmail) {
        const mail = emails.hotelAlert(ctx.settings.hotel, 'Cash variance at shift close', [['Cashier', ctx.user.name], ['Expected', naira(expected)], ['Counted', naira(counted)], ['Variance', naira(variance)]], note)
        const to = ctx.settings.notifyEmail
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { expected, variance }
    },
  }),
}
