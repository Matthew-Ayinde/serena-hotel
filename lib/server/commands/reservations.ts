import 'server-only'
import { queueTurnover } from './housekeeping'
import { z } from 'zod'
import { fmtDate, nightsBetween, nowISO, shift } from '../../dates'
import { naira, plural } from '../../format'
import { phoneKey } from '../../guests'
import { fmtDeadline } from '../../holds'
import { stayTerms } from '../../policies'
import { stayQuote, withTaxes } from '../../pricing'
import { promoValid, quoteStay, type RateBook } from '../../rates'
import type { DayRule, Dept, Group, Guest, Promo, Reservation, Room, RoomType, Season, Source } from '../../types'
import { SOURCES } from '../../types'
import { signLink } from '../auth'
import { newId } from '../db'
import { env } from '../env'
import { emails, sendMail } from '../mailer'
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
  planLabel,
  portalUrl,
  recordPayments,
  roomNo,
  roomType,
  taxes,
  typeLeft,
  type Ctx,
  isoDate,
} from './context'

export async function loadRateBook(ctx: Pick<Ctx, 'tx' | 'settings'>): Promise<RateBook> {
  const types = await ctx.tx.find<RoomType>('roomTypes')
  const seasons = await ctx.tx.find<Season>('seasons')
  const rules = await ctx.tx.find<DayRule & { id: string }>('dayRules')
  return {
    baseRates: Object.fromEntries(types.map((t) => [t.id, t.rate])),
    weekendUplift: ctx.settings.weekendUplift,
    seasons,
    dayRules: Object.fromEntries(rules.map(({ id, ...r }) => [id, r])),
    plans: ctx.settings.ratePlans,
  }
}

export { portalUrl } from './context'

const guestInput = z.object({
  id: z.string().optional(),
  firstName: z.string().trim().max(60),
  lastName: z.string().trim().max(60),
  phone: z.string().trim().max(30),
  email: z.string().trim().max(120),
  marketing: z.boolean().optional(),
})

export const newReservationSchema = z.object({
  guest: guestInput,
  typeId: z.string(),
  roomId: z.string().nullable(),
  checkIn: isoDate,
  checkOut: isoDate,
  adults: z.number().int().min(1).max(8),
  children: z.number().int().min(0).max(6),
  source: z.enum(SOURCES as [Source, ...Source[]]),
  ratePlan: z.string(),
  rate: z.number().int().positive().optional(),
  eta: z.string().max(5).optional(),
  notes: z.string().max(1000).optional(),
  payment: paymentSchema.optional(),
  extras: z.array(z.object({ dept: z.string(), desc: z.string().max(120), amount: z.number().int() })).max(10).optional(),
  promoCode: z.string().max(20).optional(),
  groupId: z.string().optional(),
  agent: z.string().max(80).optional(),
})
type ManualReservation = z.infer<typeof newReservationSchema>
export type NewReservationInput = Omit<ManualReservation, 'payment'> & {
  payment?: ManualReservation['payment'] | { method: 'Paystack'; amount: number; ref: string }
}

/** Shared by the staff app and the public booking engine (`web: true`). */
/** Signed link that lets the guest pay without signing in. Valid a little beyond the hold itself. */
export const holdPayUrl = async (resId: string) => `${env.siteUrl}/pay/${await signLink({ kind: 'pay', resId }, '5d')}`

export async function createReservationCore(ctx: Ctx, input: NewReservationInput, opts: { web?: boolean; hold?: { until: string; deposit: number; checkout?: boolean } } = {}) {
  if (input.extras?.some(e => e.dept.trim().toLowerCase() === 'minibar')) fail('Post minibar charges from Housekeeping → Rooms.')
  const nights = nightsBetween(input.checkIn, input.checkOut)
  if (nights < 1) fail('Check-out must be at least one night after check-in.')
  if (input.checkIn < ctx.today && !opts.web) fail('Check-in cannot be in the past.')
  const type = await roomType(ctx, input.typeId)
  if (input.adults + input.children > type.capacity + 1) fail(`${type.name} sleeps up to ${type.capacity} guests.`)

  // Lock the room (or the room type) so concurrent bookings re-check availability.
  if (input.roomId) {
    const room = await mustGet<Room>(ctx, 'rooms', input.roomId, 'Room')
    await ctx.tx.lock('rooms', room.id)
    if (room.hk === 'ooo') fail(`Room ${room.number} is out of order and can't be sold.`)
    if (room.active === false) fail(`Room ${room.number} is not in service.`)
    if (room.typeId !== input.typeId) input.typeId = room.typeId
    const clash = await findClash(ctx, room.id, input.checkIn, input.checkOut)
    if (clash) fail(await conflictMessage(ctx, room.id, clash))
  } else {
    await ctx.tx.lock('roomTypes', input.typeId)
  }
  const left = await typeLeft(ctx, input.typeId, input.checkIn, input.checkOut)
  if (left < 1) fail(input.roomId ? `No ${type.name} rooms left for those dates — the hotel would be overbooked.` : `No ${type.name} rooms left for those dates.`)

  // Price from the live rate book. Staff may agree a manual rate.
  const book = await loadRateBook(ctx)
  let promo: Promo | undefined
  if (input.promoCode) {
    promo = (await ctx.tx.get<Promo>('promos', input.promoCode.toUpperCase())) ?? undefined
    if (!promoValid(promo, ctx.today)) fail('That promo code is not valid.')
  }
  const quote = quoteStay(book, input.typeId, input.checkIn, input.checkOut, input.ratePlan, promo)
  if (opts.web) {
    if (quote.closed.length) fail(`${type.name} is not available on ${quote.closed.map((d) => fmtDate(d)).join(', ')}.`)
    if (quote.minStayViolated) fail(`A minimum stay of ${quote.minStay} nights applies to these dates.`)
    if (!ctx.settings.ratePlans.find((p) => p.id === input.ratePlan)?.online) fail('That rate is not available online.')
  }
  const rate = !opts.web && input.rate ? input.rate : quote.average

  // Guest profile.
  let guest: Guest | null = null
  if (input.guest.id) {
    guest = await mustGet<Guest>(ctx, 'guests', input.guest.id, 'Guest')
    if (guest.blacklist) {
      if (!isManager(ctx)) fail(`${guest.firstName} ${guest.lastName} is on the blacklist: ${guest.blacklist.reason}. Only a manager can accept this booking.`)
      ctx.log('Guests', 'Blacklist override', `${guest.firstName} ${guest.lastName} booked by manager despite blacklist: ${guest.blacklist.reason}`)
    }
  } else {
    if (!input.guest.firstName || !input.guest.lastName) fail('Guest first and last name are required.')
    if (input.guest.phone.replace(/\D/g, '').length < 7) fail('Enter a valid phone number.')
    guest = {
      id: newId('g_'),
      firstName: input.guest.firstName.trim(),
      lastName: input.guest.lastName.trim(),
      phone: input.guest.phone.trim(),
      email: input.guest.email.trim().toLowerCase(),
      stays: 0,
      preferences: [],
      marketing: !!input.guest.marketing,
      loyaltyPoints: 0,
      createdAt: nowISO(),
    }
    await ctx.tx.insert('guests', { ...guest, phoneKey: phoneKey(guest.phone) })
  }

  const createdBy = opts.web ? 'web' : ctx.user.id
  const code = `${ctx.settings.hotel.codePrefix}-${await ctx.tx.counter('reservation', 24811)}`
  const res: Reservation = {
    id: newId('res_'),
    code,
    guestId: guest.id,
    typeId: input.typeId,
    roomId: input.roomId,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    children: input.children,
    status: 'confirmed',
    source: input.source,
    ratePlan: input.ratePlan,
    rate,
    eta: input.eta || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: nowISO(),
    createdBy,
    postedNights: [],
    promoCode: promo?.code,
    groupId: input.groupId,
    agent: input.agent,
    ...(opts.hold
      ? { hold: { until: opts.hold.until, deposit: opts.hold.deposit, ...(opts.hold.checkout ? { checkout: true, ...(input.guest.id ? {} : { newGuest: true }) } : {}) } }
      : {}),
  }
  await ctx.tx.insert('reservations', res)
  if (promo) await ctx.tx.update('promos', { _id: promo.code as never }, { $inc: { uses: 1 } })

  const name = `${guest.firstName} ${guest.lastName}`
  // A "pay now" checkout hold stays silent (no log, emails or alert) until the payment lands:
  // see secureHold. Abandoned checkouts leave no trace.
  const quiet = !!opts.hold?.checkout
  if (!quiet) ctx.log(
    'Reservations',
    opts.hold ? 'Online reservation (unpaid)' : opts.web ? 'Online booking' : 'Reservation created',
    `${name} · ${type.name}${input.roomId ? ` · Room ${await roomNo(ctx, input.roomId)}` : ''} · ${fmtDate(res.checkIn)} – ${fmtDate(res.checkOut)} (${plural(nights, 'night')}) · ${res.source}${opts.hold ? ` · held until ${fmtDeadline(opts.hold.until)}` : ''}`,
    code,
    createdBy,
  )

  for (const e of input.extras ?? []) {
    await ctx.tx.insert('charges', { id: newId('c_'), resId: res.id, date: res.checkIn, time: nowISO(), dept: e.dept as Dept, desc: e.desc, amount: Math.round(e.amount), by: createdBy })
  }
  let paid = 0
  if (input.payment && input.payment.amount > 0) paid = await recordPayments(ctx, res, [input.payment], createdBy)

  const extrasNet = (input.extras ?? []).reduce((s, e) => s + e.amount, 0)
  const total = withTaxes(rate * nights + extrasNet, taxes(ctx.settings)).total
  const payUrl = opts.hold && !quiet ? await holdPayUrl(res.id) : undefined
  if (quiet) {
    // nothing to send yet
  } else if (guest.email && /@/.test(guest.email) && opts.hold && payUrl) {
    const mail = emails.reservationHeld(ctx.settings.hotel, {
      first: guest.firstName,
      code,
      typeName: type.name,
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      nights,
      adults: res.adults,
      plan: planLabel(ctx, res.ratePlan),
      total,
      until: opts.hold.until,
      payUrl,
      portalUrl: portalUrl(code),
      extras: input.extras?.map((e) => e.desc),
    })
    const to = guest.email
    ctx.after(() => sendMail({ to, ...mail }))
  } else if (guest.email && /@/.test(guest.email)) {
    const mail = emails.bookingConfirmation(ctx.settings.hotel, {
      first: guest.firstName,
      code,
      typeName: type.name,
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      nights,
      adults: res.adults,
      plan: planLabel(ctx, res.ratePlan),
      total,
      paid,
      portalUrl: portalUrl(code),
      extras: input.extras?.map((e) => e.desc),
    })
    const to = guest.email
    ctx.after(() => sendMail({ to, ...mail }))
  }
  if (opts.web && !quiet && ctx.settings.notifyEmail) {
    const alert = emails.hotelAlert(ctx.settings.hotel, opts.hold ? 'New online reservation (awaiting payment)' : 'New online booking', [
      ['Booking', code],
      ['Guest', name],
      ['Room type', type.name],
      ['Dates', `${fmtDate(res.checkIn, 'd MMM yyyy')} – ${fmtDate(res.checkOut, 'd MMM yyyy')}`],
      ['Total', naira(total)],
      ['Paid online', naira(paid)],
      ...(opts.hold ? ([['Pay by', fmtDeadline(opts.hold.until)]] as [string, string][]) : []),
    ], opts.hold ? 'The guest reserved without paying. The room is held until the deadline above and is released automatically if no payment arrives.' : 'The booking is waiting in the Unassigned lane of the reservations calendar.')
    const to = ctx.settings.notifyEmail
    ctx.after(() => sendMail({ to, ...alert }))
  }
  return { reservation: res, total, paid, payUrl }
}

export const reservationCommands = {
  'reservation.create': def({
    screens: ['reservations', 'front-desk'],
    schema: newReservationSchema,
    async run(ctx, input) {
      const { reservation } = await createReservationCore(ctx, input)
      return { reservation }
    },
  }),

  'reservation.move': def({
    screens: ['reservations', 'front-desk'],
    schema: z.object({ id: z.string(), roomId: z.string().nullable(), checkIn: isoDate.optional() }),
    async run(ctx, { id, roomId, checkIn }) {
      const res = await getRes(ctx, id)
      if (res.status !== 'confirmed' && res.status !== 'checked_in') fail('Closed reservations cannot be moved.')
      const nights = nightsBetween(res.checkIn, res.checkOut)
      const newIn = checkIn ?? res.checkIn
      const newOut = shift(newIn, nights)
      const datesChanged = newIn !== res.checkIn
      if (res.status === 'checked_in') {
        if (datesChanged) fail('Guest is in house — dates are locked. You can only move rooms.')
        if (!roomId) fail('An in-house guest must stay assigned to a room.')
      } else if (newIn < ctx.today) fail('A booking cannot be moved into the past.')
      let target: Room | null = null
      if (roomId) {
        target = await mustGet<Room>(ctx, 'rooms', roomId, 'Room')
        await ctx.tx.lock('rooms', roomId)
        if (target.hk === 'ooo') fail(`Room ${target.number} is out of order (${target.oooReason ?? 'maintenance'}).`)
        const clash = await findClash(ctx, roomId, newIn, newOut, id)
        if (clash) fail(await conflictMessage(ctx, roomId, clash))
      }
      const newType = target?.typeId ?? res.typeId
      if (!roomId || newType !== res.typeId || datesChanged) {
        await ctx.tx.lock('roomTypes', newType)
        if ((await typeLeft(ctx, newType, newIn, newOut, id)) < 1) fail('No rooms of that type left for those dates.')
      }
      const roomChanged = roomId !== res.roomId
      if (!roomChanged && !datesChanged) return { message: 'No change' }
      const parts: string[] = []
      const fromNo = await roomNo(ctx, res.roomId)
      if (roomChanged) parts.push(roomId ? `Room ${res.roomId ? fromNo : 'unassigned'} → ${target!.number}` : `Unassigned from Room ${fromNo}`)
      if (datesChanged) parts.push(`dates ${fmtDate(res.checkIn)} → ${fmtDate(newIn)}`)
      const typeChanged = newType !== res.typeId
      const upgrade = typeChanged ? ` (room type changed to ${(await roomType(ctx, newType)).name})` : ''
      await ctx.tx.set('reservations', id, { roomId, checkIn: newIn, checkOut: newOut, typeId: newType,
        ...(roomChanged && res.status === 'checked_in' ? { cardRevision: (res.cardRevision ?? 0) + 1, cardsForCurrentStayDetails: 0 } : {}),
      })
      if (res.status === 'checked_in' && roomChanged && res.roomId) {
        await ctx.tx.set('rooms', res.roomId, { hk: 'dirty' })
        await queueTurnover(ctx, res.roomId, 'Guest moved to another room.')
      }
      const name = await guestName(ctx, res.guestId)
      const message = `${name}: ${parts.join(', ')}${upgrade}`
      ctx.log(res.status === 'checked_in' ? 'Front desk' : 'Reservations', res.status === 'checked_in' ? 'Room move' : 'Reservation amended', message, res.code)
      return { message }
    },
  }),

  'reservation.amend': def({
    screens: ['reservations', 'front-desk'],
    schema: z.object({
      id: z.string(),
      adults: z.number().int().min(1).max(8).optional(),
      children: z.number().int().min(0).max(6).optional(),
      eta: z.string().max(5).optional(),
      notes: z.string().max(1000).optional(),
      source: z.enum(SOURCES as [Source, ...Source[]]).optional(),
      ratePlan: z.string().optional(),
      rate: z.number().int().positive().optional(),
      checkOut: isoDate.optional(),
      expectedCheckOut: isoDate.optional(),
    }),
    async run(ctx, { id, expectedCheckOut, ...patch }) {
      const res = await getRes(ctx, id)
      if (expectedCheckOut && (res.status !== 'checked_in' || res.checkOut !== expectedCheckOut || !patch.checkOut || patch.checkOut <= ctx.today || patch.checkOut <= expectedCheckOut)) {
        fail('The stay changed or the new date is not later. Review the current departure before extending.')
      }
      if (res.status !== 'confirmed' && res.status !== 'checked_in') fail('Closed reservations cannot be changed.')
      const set: Partial<Reservation> = {}
      const changed: string[] = []
      for (const k of ['adults', 'children', 'eta', 'notes', 'source', 'ratePlan', 'rate'] as const) {
        if (patch[k] !== undefined && patch[k] !== res[k]) {
          ;(set as Record<string, unknown>)[k] = patch[k]
          changed.push(k === 'ratePlan' ? `rate plan ${planLabel(ctx, String(patch[k]))}` : k === 'rate' ? `rate ${naira(patch.rate!)}` : k)
        }
      }
      if (patch.ratePlan && patch.rate === undefined && patch.ratePlan !== res.ratePlan) {
        const book = await loadRateBook(ctx)
        set.rate = quoteStay(book, res.typeId, res.checkIn, res.checkOut, patch.ratePlan).average
      }
      if (patch.checkOut && patch.checkOut !== res.checkOut) {
        if (patch.checkOut <= res.checkIn) fail('Check-out must be after check-in.')
        if (res.status === 'checked_in' && patch.checkOut < ctx.today) fail('Check-out cannot be in the past.')
        if (patch.checkOut > res.checkOut) {
          if (res.roomId) {
            await ctx.tx.lock('rooms', res.roomId)
            const clash = await findClash(ctx, res.roomId, res.checkIn, patch.checkOut, id)
            if (clash) fail(await conflictMessage(ctx, res.roomId, clash))
          }
          await ctx.tx.lock('roomTypes', res.typeId)
          if ((await typeLeft(ctx, res.typeId, res.checkIn, patch.checkOut, id)) < 1) fail('No rooms left to extend the stay.')
        }
        set.checkOut = patch.checkOut
        if (res.status === 'checked_in') {
          set.cardRevision = (res.cardRevision ?? 0) + 1
          set.cardsForCurrentStayDetails = 0
        }
        changed.push(`check-out ${fmtDate(res.checkOut)} → ${fmtDate(patch.checkOut)}`)
      }
      if (!changed.length) return { message: 'No change' }
      await ctx.tx.set('reservations', id, set)
      const message = `${await guestName(ctx, res.guestId)}: ${changed.join(', ')}`
      ctx.log('Reservations', 'Reservation amended', message, res.code)
      return { message }
    },
  }),

  'reservation.setGuest': def({
    screens: ['reservations', 'front-desk'],
    schema: z.object({ id: z.string(), guestId: z.string() }),
    async run(ctx, { id, guestId }) {
      const res = await getRes(ctx, id)
      const g = await mustGet<Guest>(ctx, 'guests', guestId, 'Guest')
      if (g.blacklist && !isManager(ctx)) fail(`${g.firstName} ${g.lastName} is on the blacklist. Only a manager can accept this booking.`)
      await ctx.tx.set('reservations', id, { guestId, ...(res.status === 'checked_in' && guestId !== res.guestId
        ? { cardRevision: (res.cardRevision ?? 0) + 1, cardsForCurrentStayDetails: 0 } : {}) })
      ctx.log('Reservations', 'Guest changed', `${res.code} now booked for ${g.firstName} ${g.lastName}`, res.code)
    },
  }),

  /** Payments are non-refundable (see lib/policies.ts): cancelling keeps whatever was paid on the folio. */
  'reservation.cancel': def({
    screens: ['reservations', 'front-desk'],
    schema: z.object({ id: z.string(), reason: z.string().min(2).max(200) }),
    async run(ctx, { id, reason }) {
      const res = await getRes(ctx, id)
      if (res.status !== 'confirmed') fail('Only confirmed bookings can be cancelled.')
      const noShow = stayTerms(res, ctx.settings.hotel.checkInTime).stage === 'closed'
      const retained = (await folio(ctx, id)).totals.paid
      await ctx.tx.set('reservations', id, { status: 'cancelled', cancelReason: reason })
      const g = await ctx.tx.get<Guest>('guests', res.guestId)
      ctx.log('Reservations', 'Booking cancelled', `${g ? `${g.firstName} ${g.lastName}` : 'Guest'} · ${reason} · ${retained > 0 ? `${naira(retained)} paid, non-refundable` : 'nothing paid'}${noShow ? ' · after check-in time' : ''}`, res.code)
      if (g?.email && /@/.test(g.email)) {
        const mail = emails.cancellation(ctx.settings.hotel, { first: g.firstName, code: res.code, retained, noShow })
        const to = g.email
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { retained, noShow }
    },
  }),

  'reservation.noShow': def({
    screens: ['front-desk'],
    schema: z.object({ id: z.string(), chargeFee: z.boolean() }),
    async run(ctx, { id, chargeFee }) {
      const res = await getRes(ctx, id)
      if (res.status !== 'confirmed') fail('Only confirmed bookings can be marked as no-show.')
      if (res.checkIn > ctx.today) fail('This guest is not due yet.')
      if (chargeFee) await ctx.tx.insert('charges', { id: newId('c_'), resId: id, date: ctx.today, time: nowISO(), dept: 'Cancellation', desc: 'No-show fee (1 night)', amount: res.rate, by: ctx.user.id })
      await ctx.tx.set('reservations', id, { status: 'no_show' })
      ctx.log('Reservations', 'No-show', `${await guestName(ctx, res.guestId)} did not arrive · room released${chargeFee ? ` · fee ${naira(res.rate)}` : ''}`, res.code)
    },
  }),

  'reservation.resendConfirmation': def({
    screens: ['reservations', 'front-desk'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const res = await getRes(ctx, id)
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      if (!g.email || !/@/.test(g.email)) fail('This guest has no email address.')
      const type = await roomType(ctx, res.typeId)
      const nights = nightsBetween(res.checkIn, res.checkOut)
      const payments = await ctx.tx.find<{ amount: number }>('payments', { resId: id })
      const mail = emails.bookingConfirmation(ctx.settings.hotel, {
        first: g.firstName,
        code: res.code,
        typeName: type.name,
        checkIn: res.checkIn,
        checkOut: res.checkOut,
        nights,
        adults: res.adults,
        plan: planLabel(ctx, res.ratePlan),
        total: stayQuote(res.rate, nights, taxes(ctx.settings)).total,
        paid: payments.reduce((s, p) => s + p.amount, 0),
        portalUrl: portalUrl(res.code),
      })
      ctx.after(() => sendMail({ to: g.email, ...mail }))
      ctx.log('Reservations', 'Confirmation sent', `Email to ${g.email}`, res.code)
    },
  }),

  'reservation.paymentLink': def({
    screens: ['reservations', 'front-desk', 'folio'],
    schema: z.object({ id: z.string(), amount: z.number().int().positive() }),
    async run(ctx, { id, amount }) {
      const res = await getRes(ctx, id)
      const g = await mustGet<Guest>(ctx, 'guests', res.guestId, 'Guest')
      if (!g.email || !/@/.test(g.email)) fail('This guest has no email address.')
      const token = await signLink({ kind: 'pay', resId: id, amount: String(amount) })
      const link = `${env.siteUrl}/pay/${token}`
      const mail = emails.paymentLink(ctx.settings.hotel, { first: g.firstName, code: res.code, amount, link })
      ctx.after(() => sendMail({ to: g.email, ...mail }))
      ctx.log('Billing', 'Payment link sent', `${naira(amount)} · ${g.firstName} ${g.lastName} · ${g.email}`, res.code)
      return { link }
    },
  }),

  'group.create': def({
    screens: ['reservations'],
    schema: z.object({
      name: z.string().min(2).max(80),
      contact: z.string().min(2).max(80),
      phone: z.string().max(30),
      email: z.string().max(120),
      checkIn: isoDate,
      checkOut: isoDate,
      cutoff: isoDate,
    }).and(z.union([
      z.object({ allocations: z.array(z.object({
        typeId: z.string().min(1),
        rate: z.number().int().positive(),
        guestName: z.string().trim().max(100).optional(),
      })).min(2).max(60) }),
      z.object({ rooms: z.number().int().min(2).max(60), typeId: z.string(), rate: z.number().int().positive() }),
    ])),
    async run(ctx, p) {
      const allocations = 'allocations' in p ? p.allocations :
        Array.from({ length: p.rooms }, () => ({ typeId: p.typeId, rate: p.rate, guestName: '' }))
      if (nightsBetween(p.checkIn, p.checkOut) < 1) fail('Check-out must be after check-in.')
      if (p.checkIn < ctx.today) fail('Groups cannot start in the past.')
      const summary: string[] = []
      for (const id of [...new Set(allocations.map(a => a.typeId))].sort()) {
        const type = await roomType(ctx, id)
        await ctx.tx.lock('roomTypes', id)
        const left = await typeLeft(ctx, id, p.checkIn, p.checkOut)
        const count = allocations.filter(a => a.typeId === id).length
        if (left < count) fail(`Only ${left} ${type.name} rooms are free for those dates.`)
        summary.push(`${count} × ${type.name}`)
      }
      const contactGuestId = newId('g_')
      const group: Group = {
        id: newId('grp_'), name: p.name, contact: p.contact, contactGuestId, checkIn: p.checkIn, checkOut: p.checkOut,
        rooms: allocations.length, allocations: allocations.map(({ typeId, rate }) => ({ typeId, rate })),
        cutoff: p.cutoff, createdAt: nowISO(), createdBy: ctx.user.id,
      }
      await ctx.tx.insert('groups', group)
      const [first, ...rest] = p.contact.split(' ')
      const contact: Guest = { id: contactGuestId, firstName: first || p.contact, lastName: rest.join(' ') || p.name, phone: p.phone, email: p.email.toLowerCase(), stays: 0, preferences: [], createdAt: nowISO() }
      await ctx.tx.insert('guests', { ...contact, phoneKey: phoneKey(contact.phone) })
      for (const { typeId, rate, guestName } of allocations) {
        let guestId = contact.id
        if (guestName) {
          const [firstName, ...surname] = guestName.split(/\s+/)
          guestId = newId('g_')
          const guest: Guest = { id: guestId, firstName, lastName: surname.join(' '), phone: '', email: '', stays: 0, preferences: [], createdAt: nowISO() }
          await ctx.tx.insert('guests', { ...guest, phoneKey: '' })
        }
        const code = `${ctx.settings.hotel.codePrefix}-${await ctx.tx.counter('reservation', 24811)}`
        await ctx.tx.insert('reservations', {
          id: newId('res_'), code, guestId, typeId, roomId: null, checkIn: p.checkIn, checkOut: p.checkOut, adults: 1, children: 0,
          status: 'confirmed', source: 'Phone', ratePlan: 'RO', rate, createdAt: nowISO(), createdBy: ctx.user.id,
          postedNights: [], groupId: group.id, notes: `Group: ${p.name} · rooming list due ${fmtDate(p.cutoff)}`,
        } satisfies Reservation)
      }
      ctx.log('Reservations', 'Group block created', `${p.name} · ${summary.join(', ')} · ${fmtDate(p.checkIn)} – ${fmtDate(p.checkOut)} · ${naira(allocations.reduce((sum, a) => sum + a.rate, 0))}/night`, group.id)
      return { group }
    },
  }),

  'group.release': def({
    screens: ['reservations'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const group = await mustGet<Group>(ctx, 'groups', id, 'Group')
      const unnamed = await ctx.tx.find<Reservation>('reservations', { groupId: id, status: 'confirmed', roomId: null })
      const contactIds = new Set(unnamed.map((r) => r.guestId))
      let released = 0
      for (const r of unnamed) {
        if (group.contactGuestId ? r.guestId === group.contactGuestId : contactIds.size === 1) {
          await ctx.tx.set('reservations', r.id, { status: 'cancelled', cancelReason: 'Unused group rooms released at cut-off' })
          released++
        }
      }
      ctx.log('Reservations', 'Group rooms released', `${group.name} · ${released} unused rooms back on sale`, id)
      return { released }
    },
  }),
}
