import 'server-only'
import type { Document, Filter } from 'mongodb'
import { shift } from '../dates'
import type { Role, Settings, WorkingSet } from '../types'
import { canAccess, SUPERVISOR_TEAMS } from '../permissions'
import { SYNCED, getDb, outAll } from './db'

type Synced = (typeof SYNCED)[number]

/** Which collections a role needs on its device (keeps phones light). */
function wanted(role: Role, settings: Settings): Set<Synced> {
  const can = (s: string) => canAccess(settings.permissions, role, `/staff/${s}`)
  if (role === 'housekeeping') return new Set()
  const set = new Set<Synced>(['roomTypes', 'rooms', 'staff', 'maintenance', 'requests'])
  if (can('housekeeping')) set.add('tasks')
  const frontOffice = can('front-desk') || can('reservations') || can('dashboard') || can('folio') || can('guests')
  if (frontOffice || can('housekeeping') || can('pos') || can('services')) ['reservations', 'guests'].forEach((c) => set.add(c as Synced))
  if (frontOffice) ['charges', 'payments', 'seasons', 'dayRules', 'promos', 'groups', 'waitlist', 'tickets', 'menu', 'services', 'serviceBookings'].forEach((c) => set.add(c as Synced))
  if (can('pos')) ['tickets', 'menu'].forEach((c) => set.add(c as Synced))
  if (can('services')) ['services', 'serviceBookings'].forEach((c) => set.add(c as Synced))
  if (can('rates')) ['seasons', 'dayRules', 'promos'].forEach((c) => set.add(c as Synced))
  if (can('inventory')) set.add('menu')
  if (can('accounting')) ['charges', 'payments'].forEach((c) => set.add(c as Synced))
  return set
}

const STAFF_PROJECTION = { passwordHash: 0, pinHash: 0, department: 0, salary: 0, bankAccount: 0, emergencyContact: 0 }

/**
 * Full working set (since = 0) or changes since a timestamp. Clients merge by id, so
 * re-sending a few recent documents is harmless; a 30 s overlap covers clock skew and
 * transactions that commit slightly out of order.
 */
export async function loadSync(role: Role, settings: Settings, since: number) {
  const db = await getDb()
  const bd = settings.businessDate
  const keep = wanted(role, settings)
  const limited = role === 'housekeeping_supervisor' && !['front-desk', 'reservations', 'dashboard', 'folio', 'guests', 'pos', 'services'].some(s => canAccess(settings.permissions, role, '/staff/' + s))
  const delta = since > 0
  const cutoff = new Date(since - 30_000)
  const result: Partial<Record<Synced, unknown[]>> = {}
  const serverTime = Date.now()

  const q = async (coll: Synced, initial: Filter<Document>, projection?: Document) => {
    if (!keep.has(coll)) return
    const filter = delta ? { _u: { $gt: cutoff } } : initial
    if (limited && coll === 'requests') filter.dept = { $in: SUPERVISOR_TEAMS }
    const docs = await db.collection(coll).find(filter, projection ? { projection } : {}).toArray()
    result[coll] = outAll(docs)
  }

  await Promise.all([
    q('roomTypes', {}),
    q('rooms', {}),
    q('staff', {}, STAFF_PROJECTION),
    q('menu', {}),
    q('seasons', { end: { $gte: shift(bd, -30) } }),
    q('dayRules', { date: { $gte: shift(bd, -2) } }),
    q('promos', {}),
    q('services', {}),
    q('groups', { checkOut: { $gte: shift(bd, -7) } }),
    q('waitlist', { status: { $in: ['waiting', 'offered'] } }),
    q('tasks', { $or: [{ status: { $ne: 'done' } }, { date: { $gte: shift(bd, -1) } }] }),
    q('tickets', { $or: [{ status: 'open' }, { date: { $gte: shift(bd, -1) } }] }),
    q('requests', { $or: [{ status: { $ne: 'resolved' } }, { createdAt: { $gte: shift(bd, -3) } }] }),
    q('maintenance', { $or: [{ status: { $ne: 'resolved' } }, { createdAt: { $gte: shift(bd, -7) } }] }),
    q('serviceBookings', { date: { $gte: shift(bd, -1) } }),
  ])

  // Reservations, and the guests and folio lines that belong to them.
  if (keep.has('reservations')) {
    const resFilter = delta
      ? { _u: { $gt: cutoff } }
      : { $or: [{ status: 'checked_in' },
          ...(canAccess(settings.permissions, role, '/staff/front-desk') ? [{ status: 'checked_out', cardReturn: 'follow-up' }] : []),
          { status: 'confirmed', checkIn: { $lte: shift(bd, 60) } }, { checkOut: { $gte: shift(bd, -7) }, status: { $nin: ['confirmed', 'checked_in'] } }] }
    const scope = limited && !delta ? { ...resFilter, status: { $in: ['checked_in', 'confirmed'] } } : resFilter
    const reservations = outAll<{ id: string; guestId: string }>(await db.collection('reservations').find(scope, { projection: limited ? { guestId: 1, roomId: 1, status: 1, checkIn: 1, checkOut: 1, eta: 1, typeId: 1 } : { signature: 0, idFile: 0, 'preCheckIn.idType': 0, 'preCheckIn.idNumber': 0 } }).toArray())
    result.reservations = reservations
    if (keep.has('guests')) {
      const guestFilter = delta ? { $or: [{ _u: { $gt: cutoff } }, { _id: { $in: [...new Set(reservations.map((r) => r.guestId))] as never[] } }] } : { _id: { $in: [...new Set(reservations.map((r) => r.guestId))] as never[] } }
      result.guests = outAll(await db.collection('guests').find(guestFilter, { projection: limited ? { firstName: 1, lastName: 1, vip: 1, preferences: 1 } : { idType: 0, idNumber: 0 } }).toArray())
    }
    if (keep.has('charges') || keep.has('payments')) {
      const ids = reservations.map((r) => r.id)
      const lineFilter = delta ? { $or: [{ _u: { $gt: cutoff } }, { resId: { $in: ids } }] } : { resId: { $in: ids } }
      if (keep.has('charges')) result.charges = outAll(await db.collection('charges').find(lineFilter).toArray())
      if (keep.has('payments')) result.payments = outAll(await db.collection('payments').find(lineFilter).toArray())
    }
  }

  const tombstones = delta ? (await db.collection('tombstones').find({ _u: { $gt: cutoff } }).toArray()).map((t) => ({ coll: t.coll as string, id: t.id as string })) : []
  const counters = Object.fromEntries((await db.collection('counters').find({}).toArray()).map((c) => [c._id, c.seq ?? 0])) as Record<string, number>

  return {
    serverTime,
    full: !delta,
    settings,
    data: result as Partial<WorkingSet>,
    tombstones,
    counters: { reservation: 24811 + (counters.reservation ?? 0), check: 1043 + (counters.check ?? 0), invoice: 8851 + (counters.invoice ?? 0) },
  }
}
