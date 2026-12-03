import { shift } from '@/lib/dates'
import { findDuplicates } from '@/lib/guests'
import { canAccess, type Screen } from '@/lib/permissions'
import { getDb, outAll, out } from '@/lib/server/db'
import { bad, handle, json, requireStaff } from '@/lib/server/http'
import type { Charge, Guest, Payment, Reservation } from '@/lib/types'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Read-only queries for data that is not kept in every device's working set. */
export const GET = handle(async (req: Request) => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  const { user, settings } = auth
  const url = new URL(req.url)
  const p = (k: string) => url.searchParams.get(k) ?? ''
  const q = p('q')
  const can = (...screens: Screen[]) => screens.some((s) => canAccess(settings.permissions, user.role, `/staff/${s}`))
  const db = await getDb()
  const bd = settings.businessDate
  const taxes = { serviceRate: settings.serviceRate, vatRate: settings.vatRate, levyRate: settings.levyRate }

  switch (p('type')) {
    case 'guests': {
      if (!can('guests', 'front-desk', 'reservations')) return bad('Not available for your role.', 403)
      const filter = p('filter') || 'all'
      const term = q.trim()
      const match: Record<string, unknown> = { anonymised: { $ne: true } }
      if (term) {
        const rx = { $regex: esc(term), $options: 'i' }
        const digits = term.replace(/\D/g, '')
        match.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }, { company: rx }, ...(digits.length >= 4 ? [{ phoneKey: { $regex: esc(digits) } }] : []), ...(term.includes(' ') ? [{ $expr: { $regexMatch: { input: { $concat: ['$firstName', ' ', '$lastName'] }, regex: esc(term), options: 'i' } } }] : [])]
      }
      if (filter === 'vip') match.vip = true
      if (filter === 'corporate') match.company = { $exists: true, $nin: ['', null] }
      if (filter === 'blacklisted') match.blacklist = { $exists: true }
      // Duplicate detection runs over light projections of every live profile.
      const light = outAll<Guest>(await db.collection('guests').find({ anonymised: { $ne: true } }, { projection: { firstName: 1, lastName: 1, phone: 1 } }).toArray())
      const dups = findDuplicates(light)
      if (filter === 'duplicates') match._id = { $in: [...dups.keys()] }
      if (filter === 'inhouse') {
        const ids = await db.collection('reservations').distinct('guestId', { status: 'checked_in' })
        match._id = { $in: ids }
      }
      const limit = Math.min(Number(p('limit')) || 60, 200)
      const page = Math.max(Number(p('page')) || 0, 0)
      const [total, docs] = await Promise.all([
        db.collection('guests').countDocuments(match),
        db.collection('guests').find(match).sort({ spend: -1, stays: -1, lastName: 1 }).skip(page * limit).limit(limit).toArray(),
      ])
      const guests = outAll<Guest>(docs)
      const ids = guests.map((g) => g.id)
      const res = outAll<Reservation>(await db.collection('reservations').find({ guestId: { $in: ids } }, { projection: { guestId: 1, status: 1, checkIn: 1, checkOut: 1 } }).toArray())
      const [counts] = await db
        .collection('guests')
        .aggregate([
          { $match: { anonymised: { $ne: true } } },
          { $group: { _id: null, all: { $sum: 1 }, vip: { $sum: { $cond: ['$vip', 1, 0] } }, corporate: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$company', ''] } }, 0] }, 1, 0] } }, marketing: { $sum: { $cond: ['$marketing', 1, 0] } }, blacklisted: { $sum: { $cond: [{ $ifNull: ['$blacklist', false] }, 1, 0] } } } },
        ])
        .toArray()
      const inHouse = (await db.collection('reservations').distinct('guestId', { status: 'checked_in' })).length
      return json({
        ok: true,
        total,
        guests: guests.map((g) => {
          const own = res.filter((r) => r.guestId === g.id)
          return {
            ...g,
            duplicate: dups.has(g.id),
            inHouse: own.some((r) => r.status === 'checked_in'),
            upcoming: own.filter((r) => r.status === 'confirmed').map((r) => r.checkIn).sort()[0],
            lastStay: own.filter((r) => r.status === 'checked_out').map((r) => r.checkOut).sort().at(-1),
            totalStays: g.stays + own.filter((r) => r.status === 'checked_out').length,
          }
        }),
        counts: { ...(counts ?? {}), inhouse: inHouse, duplicates: dups.size },
      })
    }

    case 'guest': {
      if (!can('guests', 'front-desk')) return bad('Not available for your role.', 403)
      const id = p('id')
      const g = out<Guest>(await db.collection('guests').findOne({ _id: id as never }))
      if (!g) return json({ ok: true, guest: null })
      const reservations = outAll<Reservation>(await db.collection('reservations').find({ guestId: id }, { projection: { signature: 0 } }).sort({ checkIn: -1 }).toArray())
      const resIds = reservations.map((r) => r.id)
      const charges = outAll<Charge>(await db.collection('charges').find({ resId: { $in: resIds } }).toArray())
      const payments = outAll<Payment>(await db.collection('payments').find({ resId: { $in: resIds } }).toArray())
      const or: Record<string, unknown>[] = [{ firstName: { $regex: `^${esc(g.firstName)}$`, $options: 'i' }, lastName: { $regex: `^${esc(g.lastName)}$`, $options: 'i' } }]
      const pk = g.phone.replace(/\D/g, '').slice(-10)
      if (pk.length === 10) or.push({ phoneKey: pk })
      const dupes = outAll<Guest>(await db.collection('guests').find({ _id: { $ne: id as never }, anonymised: { $ne: true }, $or: or }).limit(3).toArray())
      const dupeStays = dupes.length ? await db.collection('reservations').aggregate([{ $match: { guestId: { $in: dupes.map((d) => d.id) } } }, { $group: { _id: '$guestId', n: { $sum: 1 } } }]).toArray() : []
      const surveys = outAll(await db.collection('surveys').find({ resId: { $in: resIds } }).toArray())
      const requests = outAll(await db.collection('requests').find({ resId: { $in: resIds } }).sort({ createdAt: -1 }).limit(20).toArray())
      return json({ ok: true, guest: g, reservations, charges, payments, duplicates: dupes.map((d) => ({ ...d, bookings: dupeStays.find((x) => x._id === d.id)?.n ?? 0 })), surveys, requests })
    }

    case 'folio': {
      if (!can('folio', 'front-desk')) return bad('Not available for your role.', 403)
      const id = p('id')
      const res = out<Reservation>(await db.collection('reservations').findOne({ _id: id as never }))
      if (!res) return json({ ok: true, reservation: null })
      const [guest, room, charges, payments] = await Promise.all([
        db.collection('guests').findOne({ _id: res.guestId as never }),
        res.roomId ? db.collection('rooms').findOne({ _id: res.roomId as never }) : null,
        db.collection('charges').find({ resId: id }).sort({ time: 1 }).toArray(),
        db.collection('payments').find({ resId: id }).sort({ time: 1 }).toArray(),
      ])
      return json({ ok: true, reservation: res, guest: out(guest), room: out(room), charges: outAll(charges), payments: outAll(payments) })
    }

    case 'audit': {
      if (!can('audit', 'dashboard')) return bad('Not available for your role.', 403)
      const match: Record<string, unknown> = {}
      if (p('module')) match.module = p('module')
      if (p('user')) match.userId = p('user')
      if (p('before')) match.at = { $lt: p('before') }
      if (q) {
        const rx = { $regex: esc(q), $options: 'i' }
        const staffIds = (await db.collection('staff').find({ name: rx }, { projection: { _id: 1 } }).toArray()).map((s) => s._id)
        match.$or = [{ action: rx }, { detail: rx }, { ref: rx }, { userId: { $in: staffIds } }]
      }
      if (!can('audit')) Object.assign(match, {})
      const limit = Math.min(Number(p('limit')) || 100, 2000)
      const [entries, total, actors] = await Promise.all([
        db.collection('audit').find(match).sort({ at: -1 }).limit(limit).toArray(),
        db.collection('audit').countDocuments(match),
        db.collection('audit').distinct('userId'),
      ])
      return json({ ok: true, entries: outAll(entries), total, actors })
    }

    case 'reports': {
      if (!can('reports', 'dashboard', 'accounting')) return bad('Not available for your role.', 403)
      const days = Math.min(Number(p('days')) || 30, 366)
      const from = p('from') || shift(bd, -days)
      const to = p('to') || shift(bd, -1)
      const stats = outAll(await db.collection('dailyStats').find({ date: { $gte: from, $lte: to } }).sort({ date: 1 }).toArray())
      // Forecast: rooms on the books for the next 30 nights.
      const horizon = shift(bd, 30)
      const future = outAll<Reservation>(await db.collection('reservations').find({ status: { $in: ['confirmed', 'checked_in'] }, checkIn: { $lt: horizon }, checkOut: { $gt: bd } }, { projection: { checkIn: 1, checkOut: 1, rate: 1, typeId: 1, createdAt: 1 } }).toArray())
      const rooms = await db.collection('rooms').countDocuments({ active: { $ne: false }, hk: { $ne: 'ooo' } })
      const forecast = Array.from({ length: 30 }, (_, i) => {
        const night = shift(bd, i)
        const on = future.filter((r) => r.checkIn <= night && r.checkOut > night)
        return { date: night, rooms: on.length, revenue: on.reduce((s, r) => s + r.rate, 0), occupancy: rooms ? on.length / rooms : 0 }
      })
      // Length of stay and lead time from stays that checked out in the period.
      const done = outAll<Reservation>(await db.collection('reservations').find({ status: 'checked_out', checkOut: { $gte: from, $lte: shift(to, 1) } }, { projection: { checkIn: 1, checkOut: 1, createdAt: 1, source: 1 } }).toArray())
      const los = done.length ? done.reduce((s, r) => s + (Date.parse(r.checkOut) - Date.parse(r.checkIn)) / 86_400_000, 0) / done.length : 0
      const posTickets = await db.collection('tickets').aggregate([{ $match: { date: { $gte: from, $lte: to }, status: { $in: ['settled', 'posted'] } } }, { $unwind: '$lines' }, { $group: { _id: '$lines.name', qty: { $sum: '$lines.qty' }, revenue: { $sum: { $multiply: ['$lines.qty', '$lines.price'] } } } }, { $sort: { revenue: -1 } }, { $limit: 10 }]).toArray()
      const hk = await db.collection('tasks').aggregate([{ $match: { status: 'done', date: { $gte: from, $lte: shift(to, 1) } } }, { $group: { _id: '$assignee', done: { $sum: 1 } } }]).toArray()
      return json({ ok: true, stats, forecast, los, departures: done.length, topItems: posTickets, housekeeping: hk })
    }

    case 'inventory': {
      if (!can('inventory')) return bad('Not available for your role.', 403)
      const [stock, movements, orders] = await Promise.all([
        db.collection('stock').find({}).sort({ store: 1, name: 1 }).toArray(),
        db.collection('movements').find({}).sort({ at: -1 }).limit(150).toArray(),
        db.collection('purchaseOrders').find({}).sort({ createdAt: -1 }).limit(60).toArray(),
      ])
      return json({ ok: true, stock: outAll(stock), movements: outAll(movements), orders: outAll(orders) })
    }

    case 'accounting': {
      if (!can('accounting')) return bad('Not available for your role.', 403)
      const from = p('from') || shift(bd, -30)
      const to = p('to') || bd
      const [expenses, charges, payments, tickets, shifts, ledger, stats] = await Promise.all([
        db.collection('expenses').find({ date: { $gte: from, $lte: to } }).sort({ date: -1 }).toArray(),
        db.collection('charges').aggregate([{ $match: { date: { $gte: from, $lte: to }, void: { $exists: false } } }, { $group: { _id: { date: '$date', dept: '$dept' }, net: { $sum: '$amount' } } }]).toArray(),
        db.collection('payments').aggregate([{ $match: { date: { $gte: from, $lte: to } } }, { $group: { _id: { date: '$date', method: '$method' }, amount: { $sum: '$amount' } } }]).toArray(),
        db.collection('tickets').aggregate([{ $match: { date: { $gte: from, $lte: to }, status: 'settled' } }, { $unwind: '$payments' }, { $group: { _id: { date: '$date', method: '$payments.method' }, amount: { $sum: '$payments.amount' }, net: { $sum: '$net' } } }]).toArray(),
        db.collection('shifts').find({ openedAt: { $gte: from } }).sort({ openedAt: -1 }).limit(40).toArray(),
        db.collection('payments').aggregate([{ $match: { method: 'City ledger' } }, { $group: { _id: '$company', owed: { $sum: '$amount' }, count: { $sum: 1 } } }]).toArray(),
        db.collection('dailyStats').find({ date: { $gte: from, $lte: to } }).sort({ date: 1 }).toArray(),
      ])
      const settled = await db.collection('ledgerPayments').aggregate([{ $group: { _id: '$company', paid: { $sum: '$amount' } } }]).toArray()
      const [posNet] = await db.collection('tickets').aggregate([{ $match: { date: { $gte: from, $lte: to }, status: 'settled' } }, { $group: { _id: null, net: { $sum: '$net' } } }]).toArray()
      const ledgerPayments = outAll(await db.collection('ledgerPayments').find({}).sort({ date: -1 }).limit(50).toArray())
      return json({ ok: true, from, to, expenses: outAll(expenses), charges, payments, tickets, shifts: outAll(shifts), ledger, settled, ledgerPayments, posNet: posNet?.net ?? 0, stats: outAll(stats), taxes })
    }

    case 'events': {
      if (!can('events')) return bad('Not available for your role.', 403)
      const [halls, events] = await Promise.all([db.collection('halls').find({}).toArray(), db.collection('events').find({ start: { $gte: shift(bd, -60) } }).sort({ start: 1 }).toArray()])
      return json({ ok: true, halls: outAll(halls), events: outAll(events) })
    }

    case 'hr': {
      const manager = user.role === 'manager'
      if (!can('hr') && !manager) {
        const [roster, leave] = await Promise.all([db.collection('roster').find({ staffId: user.id, date: { $gte: shift(bd, -7) } }).toArray(), db.collection('leave').find({ staffId: user.id }).sort({ createdAt: -1 }).toArray()])
        return json({ ok: true, staff: [], roster: outAll(roster), leave: outAll(leave), incidents: [], payroll: [] })
      }
      const from = p('from') || bd
      const [staff, roster, leave, incidents, payroll] = await Promise.all([
        db.collection('staff').find({}, { projection: { passwordHash: 0, pinHash: 0 } }).sort({ name: 1 }).toArray(),
        db.collection('roster').find({ date: { $gte: from, $lte: shift(from, 13) } }).toArray(),
        db.collection('leave').find({}).sort({ createdAt: -1 }).limit(100).toArray(),
        db.collection('incidents').find({}).sort({ date: -1 }).limit(100).toArray(),
        db.collection('payroll').find({}).sort({ month: -1 }).limit(12).toArray(),
      ])
      return json({ ok: true, staff: outAll(staff), roster: outAll(roster), leave: outAll(leave), incidents: outAll(incidents), payroll: outAll(payroll) })
    }

    case 'calendar': {
      if (!can('reservations', 'front-desk')) return bad('Not available for your role.', 403)
      const from = p('from')
      const to = p('to')
      const reservations = outAll<Reservation>(await db.collection('reservations').find({ status: { $in: ['confirmed', 'checked_in', 'checked_out'] }, checkIn: { $lte: to }, checkOut: { $gte: from } }, { projection: { signature: 0 } }).toArray())
      const guests = outAll<Guest>(await db.collection('guests').find({ _id: { $in: [...new Set(reservations.map((r) => r.guestId))] as never[] } }).toArray())
      return json({ ok: true, reservations, guests })
    }

    case 'channels': {
      if (!can('channels')) return bad('Not available for your role.', 403)
      return json({ ok: true, channels: outAll(await db.collection('channels').find({}).toArray()) })
    }

    case 'misc': {
      const [handovers, lostFound, preventive, surveys] = await Promise.all([
        can('front-desk') ? db.collection('handovers').find({}).sort({ at: -1 }).limit(20).toArray() : [],
        can('housekeeping', 'front-desk') ? db.collection('lostFound').find({}).sort({ foundAt: -1 }).limit(100).toArray() : [],
        can('maintenance') ? db.collection('preventive').find({}).toArray() : [],
        can('guests', 'dashboard') ? db.collection('surveys').find({}).sort({ at: -1 }).limit(100).toArray() : [],
      ])
      return json({ ok: true, handovers: outAll(handovers), lostFound: outAll(lostFound), preventive: outAll(preventive), surveys: outAll(surveys) })
    }

    case 'export': {
      if (user.role !== 'manager') return bad('Only managers can export a backup.', 403)
      const colls = ['settings', 'roomTypes', 'rooms', 'guests', 'reservations', 'charges', 'payments', 'tasks', 'tickets', 'menu', 'seasons', 'dayRules', 'promos', 'companies', 'groups', 'waitlist', 'requests', 'handovers', 'maintenance', 'preventive', 'lostFound', 'stock', 'movements', 'purchaseOrders', 'expenses', 'shifts', 'services', 'serviceBookings', 'halls', 'events', 'roster', 'leave', 'incidents', 'payroll', 'surveys', 'channels', 'dailyStats', 'audit']
      const dump: Record<string, unknown> = { exportedAt: new Date().toISOString(), hotel: settings.hotel.name }
      for (const c of colls) dump[c] = await db.collection(c).find({}, c === 'staff' ? { projection: { passwordHash: 0, pinHash: 0 } } : {}).toArray()
      dump.staff = await db.collection('staff').find({}, { projection: { passwordHash: 0, pinHash: 0 } }).toArray()
      return new Response(JSON.stringify(dump), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="serena-backup-${bd}.json"`, 'Cache-Control': 'no-store' } })
    }

    case 'guestExport': {
      if (!can('guests')) return bad('Not available for your role.', 403)
      const guests = outAll<Guest>(await db.collection('guests').find({ anonymised: { $ne: true } }).sort({ lastName: 1 }).toArray())
      return json({ ok: true, guests })
    }

    default:
      return bad('Unknown query', 400)
  }
})
