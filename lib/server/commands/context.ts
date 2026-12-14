import 'server-only'
import { z } from 'zod'
import { dateRange, fmtDate, lagosTime, nightsBetween, nowISO } from '../../dates'
import { naira, plural } from '../../format'
import { canAccess, type Screen } from '../../permissions'
import { holdSecured } from '../../holds'
import { folioTotals, withTaxes, type TaxRates } from '../../pricing'
import type { AuditEntry, Charge, Guest, Module, PayMethod, Payment, Reservation, Role, Room, RoomType, Settings, StaffUser } from '../../types'
import { newId, type Tx } from '../db'
import { env } from '../env'
import { emails, sendMail } from '../mailer'

export class CommandError extends Error {}
export const fail = (message: string): never => {
  throw new CommandError(message)
}

/** A calendar date (YYYY-MM-DD) that actually exists. Date maths on anything else throws, so reject it up front. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.').refine((s) => !Number.isNaN(Date.parse(s)), 'Choose a valid date.')

export type Actor = StaffUser & { sessionId?: string }

export interface Ctx {
  tx: Tx
  user: Actor
  settings: Settings
  /** Business date (YYYY-MM-DD) — "today" for hotel operations until night audit closes it. */
  today: string
  now: string
  audit: Omit<AuditEntry, 'id'>[]
  afterCommit: (() => Promise<unknown>)[]
  log(module: Module, action: string, detail: string, ref?: string, userId?: string): void
  after(fn: () => Promise<unknown>): void
}

export interface CommandDef<P = unknown> {
  /** User needs access to at least one of these screens. Omit for any signed-in staff. */
  screens?: Screen[]
  /** Restrict to these roles (managers always pass). */
  roles?: Role[]
  /** Only server code may run it (payment fulfilment), never a browser request. */
  internal?: boolean
  schema: z.ZodType<P>
  run(ctx: Ctx, payload: P): Promise<Record<string, unknown> | void>
}

export const def = <P>(d: CommandDef<P>) => d as CommandDef<unknown>

export function allowed(ctx: { user: Actor; settings: Settings }, d: CommandDef) {
  if (d.roles && ctx.user.role !== 'manager' && !d.roles.includes(ctx.user.role)) return false
  if (d.screens && !d.screens.some((s) => canAccess(ctx.settings.permissions, ctx.user.role, `/staff/${s}`))) return false
  return true
}

export const isManager = (ctx: Ctx) => ctx.user.role === 'manager'

export const taxes = (s: Settings): TaxRates => ({ serviceRate: s.serviceRate, vatRate: s.vatRate, levyRate: s.levyRate })

/* ── Lookups ──────────────────────────────────────────────────────────────── */

export async function mustGet<T>(ctx: Ctx, coll: string, id: string, label: string) {
  const doc = await ctx.tx.get<T>(coll, id)
  if (!doc) fail(`${label} not found.`)
  return doc as T
}

export const getRes = (ctx: Ctx, id: string) => mustGet<Reservation>(ctx, 'reservations', id, 'Reservation')

export async function guestName(ctx: Ctx, guestId: string) {
  const g = await ctx.tx.get<Guest>('guests', guestId)
  return g ? `${g.firstName} ${g.lastName}` : 'Unknown guest'
}

export async function roomNo(ctx: Ctx, roomId: string | null | undefined) {
  if (!roomId) return '—'
  const r = await ctx.tx.get<Room>('rooms', roomId)
  return r?.number ?? '—'
}

export async function roomType(ctx: Ctx, typeId: string) {
  return mustGet<RoomType>(ctx, 'roomTypes', typeId, 'Room type')
}

export const planLabel = (ctx: Ctx, planId: string) => ctx.settings.ratePlans.find((p) => p.id === planId || p.name === planId)?.name ?? planId

/** Reservations that hold a room and clash with the given stay. */
export async function findClash(ctx: Ctx, roomId: string, checkIn: string, checkOut: string, ignoreId?: string) {
  const list = await ctx.tx.find<Reservation>(
    'reservations',
    { roomId, status: { $in: ['confirmed', 'checked_in'] }, checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn }, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) },
    { limit: 1 },
  )
  return list[0]
}

export async function conflictMessage(ctx: Ctx, roomId: string, clash: Reservation) {
  return `Room ${await roomNo(ctx, roomId)} is already booked for ${await guestName(ctx, clash.guestId)} (${fmtDate(clash.checkIn)} – ${fmtDate(clash.checkOut)}). Double booking prevented.`
}

/** Sellable inventory left for a type over a stay, from the database. */
export async function typeLeft(ctx: Ctx, typeId: string, checkIn: string, checkOut: string, ignoreId?: string) {
  const sellable = await ctx.tx.count('rooms', { typeId, active: { $ne: false }, hk: { $ne: 'ooo' } })
  const overlapping = await ctx.tx.find<Reservation>('reservations', {
    typeId,
    status: { $in: ['confirmed', 'checked_in'] },
    checkIn: { $lt: checkOut },
    checkOut: { $gt: checkIn },
    ...(ignoreId ? { _id: { $ne: ignoreId } } : {}),
  })
  const nights = dateRange(checkIn, Math.max(1, nightsBetween(checkIn, checkOut)))
  return Math.min(...nights.map((n) => sellable - overlapping.filter((r) => r.checkIn <= n && r.checkOut > n).length))
}

/* ── Folio helpers ────────────────────────────────────────────────────────── */

/** Nights of the stay before the business date that have no posted room charge. */
export function pendingNights(res: Reservation, businessDate: string): string[] {
  const nights = dateRange(res.checkIn, nightsBetween(res.checkIn, res.checkOut)).filter((n) => n < businessDate && !res.postedNights.includes(n))
  if (!nights.length && !res.postedNights.length && res.checkIn >= businessDate) return [res.checkIn]
  return nights
}

export async function postRoomNight(ctx: Ctx, res: Reservation, night: string, by = ctx.user.id) {
  const no = await roomNo(ctx, res.roomId)
  const charge: Charge = { id: newId('c_'), resId: res.id, date: night, time: nowISO(), dept: 'Room', desc: `Room ${no} · ${planLabel(ctx, res.ratePlan)}`, amount: res.rate, by }
  await ctx.tx.insert('charges', charge)
  res.postedNights = [...res.postedNights, night]
  await ctx.tx.set('reservations', res.id, { postedNights: res.postedNights })
}

export async function folio(ctx: Ctx, resId: string) {
  const charges = await ctx.tx.find<Charge>('charges', { resId })
  const payments = await ctx.tx.find<Payment>('payments', { resId })
  return { charges, payments, totals: folioTotals(charges, payments, taxes(ctx.settings)) }
}

export interface PaymentInput {
  method: PayMethod
  amount: number
  ref?: string
}

export const paymentSchema = z.object({
  method: z.enum(['Cash', 'Card', 'Bank transfer', 'Mobile money', 'Paystack', 'City ledger']),
  amount: z.number().finite(),
  ref: z.string().max(80).optional(),
})

export async function recordPayments(ctx: Ctx, res: Reservation, items: PaymentInput[], by = ctx.user.id) {
  const valid = items.filter((i) => i.amount > 0)
  if (!valid.length) return 0
  const guest = await ctx.tx.get<Guest>('guests', res.guestId)
  const shift = await ctx.tx.find<{ id: string }>('shifts', { userId: by, closedAt: { $exists: false } }, { limit: 1 })
  for (const p of valid) {
    if (p.method === 'City ledger' && !guest?.company) fail('City ledger needs a company on the guest profile.')
    await ctx.tx.insert('payments', {
      id: newId('p_'),
      resId: res.id,
      time: nowISO(),
      date: ctx.today,
      method: p.method,
      amount: Math.round(p.amount),
      ref: p.ref?.trim() || undefined,
      by,
      shiftId: shift[0]?.id,
      company: p.method === 'City ledger' ? guest?.company : undefined,
    })
  }
  const total = valid.reduce((s, p) => s + Math.round(p.amount), 0)
  const split = valid.length > 1 ? ` (${valid.map((p) => `${p.method} ${naira(p.amount)}`).join(' + ')})` : ` by ${valid[0]!.method}`
  ctx.log('Billing', 'Payment received', `${naira(total)}${split} · ${guest ? `${guest.firstName} ${guest.lastName}` : 'Unknown guest'}`, res.code, by)
  await secureHold(ctx, res, by)
  return total
}

export const portalUrl = (code: string) => `${env.siteUrl}/manage?ref=${encodeURIComponent(code)}`

/** What the whole stay costs: posted charges plus the room nights still to come, with taxes. */
export async function projectedTotal(ctx: Ctx, res: Reservation) {
  const charges = await ctx.tx.find<Charge>('charges', { resId: res.id })
  const net = charges.filter((c) => !c.void).reduce((s, c) => s + c.amount, 0) + (res.status === 'confirmed' ? res.rate * nightsBetween(res.checkIn, res.checkOut) : 0)
  return withTaxes(net, taxes(ctx.settings)).total
}

/**
 * "Reserve now, pay later": once enough has been paid (by any channel), the hold is lifted and the
 * booking becomes a normal guaranteed reservation. The guest gets the usual confirmation.
 */
export async function secureHold(ctx: Ctx, res: Reservation, by = ctx.user.id) {
  if (!res.hold || res.status !== 'confirmed') return false
  const payments = await ctx.tx.find<Payment>('payments', { resId: res.id })
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  if (!holdSecured(paid, res.hold.deposit)) return false
  const checkout = !!res.hold.checkout
  await ctx.tx.set('reservations', res.id, {}, ['hold'])
  res.hold = undefined
  const guest = await ctx.tx.get<Guest>('guests', res.guestId)
  const type = await ctx.tx.get<RoomType>('roomTypes', res.typeId)
  const nights = nightsBetween(res.checkIn, res.checkOut)
  if (checkout) {
    // A "pay now" checkout: this is the moment the booking really happens.
    const name = guest ? `${guest.firstName} ${guest.lastName}` : 'Guest'
    ctx.log('Reservations', 'Online booking', `${name} · ${type?.name ?? 'Room'} · ${fmtDate(res.checkIn)} – ${fmtDate(res.checkOut)} (${plural(nights, 'night')}) · ${res.source} · ${naira(paid)} paid online`, res.code, by)
    if (ctx.settings.notifyEmail) {
      const alert = emails.hotelAlert(ctx.settings.hotel, 'New online booking', [
        ['Booking', res.code],
        ['Guest', name],
        ['Room type', type?.name ?? 'Room'],
        ['Dates', `${fmtDate(res.checkIn, 'd MMM yyyy')} – ${fmtDate(res.checkOut, 'd MMM yyyy')}`],
        ['Total', naira(await projectedTotal(ctx, res))],
        ['Paid online', naira(paid)],
      ], 'The booking is waiting in the Unassigned lane of the reservations calendar.')
      const to = ctx.settings.notifyEmail
      ctx.after(() => sendMail({ to, ...alert }))
    }
  } else {
    ctx.log('Reservations', 'Reservation secured', `Payment received in time · ${naira(paid)} paid · hold lifted`, res.code, by)
  }
  if (guest?.email && /@/.test(guest.email)) {
    const charges = await ctx.tx.find<Charge>('charges', { resId: res.id })
    const mail = emails.bookingConfirmation(ctx.settings.hotel, {
      first: guest.firstName,
      code: res.code,
      typeName: type?.name ?? 'Room',
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      nights,
      adults: res.adults,
      plan: planLabel(ctx, res.ratePlan),
      total: await projectedTotal(ctx, res),
      paid,
      portalUrl: portalUrl(res.code),
      extras: charges.filter((c) => !c.void && c.dept !== 'Room').map((c) => c.desc),
    })
    const to = guest.email
    ctx.after(() => sendMail({ to, ...mail }))
  }
  return true
}

export const timeNow = () => lagosTime()

export const id = newId
