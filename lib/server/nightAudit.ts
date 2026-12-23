import 'server-only'
import { businessDateAt, fmtDate, nowISO, shift } from '../dates'
import { naira, nairaCompact, pct } from '../format'
import type { Charge, DailyStat, PosTicket, Reservation, Room, Source } from '../types'
import { fail, postRoomNight, type Ctx } from './commands/context'
import { newId } from './db'
import { emails, sendMail } from './mailer'

const FNB = new Set(['Restaurant', 'Bar', 'Room service', 'Minibar'])

/** Closes the business date: posts room charges, releases no-shows, locks the day's figures and moves to the next date. */
export async function nightAudit(ctx: Ctx, expectedDate: string) {
  const bd = ctx.today
  if (expectedDate !== bd) fail('The business date changed. Refresh and review the current day.')
  if (bd >= businessDateAt(new Date(ctx.now))) fail('This day can only close from 5:00 a.m. Lagos time the following day.')
  if (ctx.settings.lastAuditDate && ctx.settings.lastAuditDate >= bd) fail('Night audit has already run for this business date.')

  // One claim per date. Transaction conflicts retry against the new date. A
  // short lease also prevents simultaneous closes on standalone demo databases.
  const token = newId('audit_')
  const claimed = await ctx.tx.update('settings', {
    _id: 'main' as never, businessDate: bd,
    $or: [{ auditLease: { $exists: false } }, { 'auditLease.until': { $lte: new Date(ctx.now) } }],
  }, { $set: { auditLease: { token, until: new Date(Date.parse(ctx.now) + 300_000) } } })
  if (!claimed) fail('This day is already closing or has closed. Refresh the business date.')
  try {
    return await closeDay(ctx, token)
  } catch (error) {
    if (!ctx.tx.session) await ctx.tx.update('settings', { _id: 'main' as never, 'auditLease.token': token }, { $unset: { auditLease: '' } })
    throw error
  }
}

async function closeDay(ctx: Ctx, token: string) {
  const bd = ctx.today

  // 1. Room charges for every in-house guest.
  const inHouse = await ctx.tx.find<Reservation>('reservations', { status: 'checked_in', checkIn: { $lte: bd }, checkOut: { $gt: bd } })
  let posted = 0
  for (const r of inHouse) {
    if (r.postedNights.includes(bd)) continue
    await postRoomNight(ctx, r, bd, 'system')
    posted++
  }

  // 2. No-shows: arrivals for this date who never came.
  const noShows = await ctx.tx.find<Reservation>('reservations', { status: 'confirmed', checkIn: { $lte: bd } })
  for (const r of noShows) await ctx.tx.set('reservations', r.id, { status: 'no_show' })

  // 3. Lock the day's figures.
  const rooms = await ctx.tx.find<Room>('rooms', { active: { $ne: false } })
  const sold = await ctx.tx.find<Reservation>('reservations', { status: { $in: ['checked_in', 'checked_out'] }, checkIn: { $lte: bd }, checkOut: { $gt: bd } })
  const charges = await ctx.tx.find<Charge>('charges', { date: bd, void: { $exists: false } })
  const tickets = await ctx.tx.find<PosTicket>('tickets', { date: bd, status: 'settled' })
  const resById = new Map(sold.map((r) => [r.id, r]))
  const extraRes = await ctx.tx.find<Reservation>('reservations', { _id: { $in: [...new Set(charges.map((c) => c.resId))].filter((id) => !resById.has(id)) as never[] } })
  for (const r of extraRes) resById.set(r.id, r)
  const roomCharges = charges.filter((c) => c.dept === 'Room')
  const roomRevenue = roomCharges.reduce((s, c) => s + c.amount, 0)
  const fnbRevenue = charges.filter((c) => FNB.has(c.dept)).reduce((s, c) => s + c.amount, 0) + tickets.reduce((s, t) => s + t.net, 0)
  const otherRevenue = charges.filter((c) => c.dept !== 'Room' && !FNB.has(c.dept)).reduce((s, c) => s + c.amount, 0)
  const bySource: Partial<Record<Source, number>> = {}
  const byPlan: Record<string, number> = {}
  for (const c of roomCharges) {
    const r = resById.get(c.resId)
    if (!r) continue
    bySource[r.source] = (bySource[r.source] ?? 0) + c.amount
    byPlan[r.ratePlan] = (byPlan[r.ratePlan] ?? 0) + c.amount
  }
  const arrivals = await ctx.tx.count('reservations', { checkIn: bd, status: { $in: ['checked_in', 'checked_out'] } })
  const departures = await ctx.tx.count('reservations', { checkOut: bd, status: 'checked_out' })
  const stat: DailyStat = {
    id: bd,
    date: bd,
    roomsAvailable: rooms.filter((r) => r.hk !== 'ooo').length,
    roomsSold: sold.length,
    roomRevenue,
    fnbRevenue,
    otherRevenue,
    bySource,
    byPlan,
    arrivals,
    departures,
    noShows: noShows.length,
  }
  await ctx.tx.db.collection('dailyStats').replaceOne({ _id: bd as never }, { ...stat, _id: bd } as never, { upsert: true, ...(ctx.tx.session ? { session: ctx.tx.session } : {}) })

  // 4. Next business date, with tomorrow's housekeeping tasks.
  const next = shift(bd, 1)
  const stillIn = await ctx.tx.find<Reservation>('reservations', { status: 'checked_in', checkOut: { $gt: next } })
  const openTasks = await ctx.tx.find<{ roomId: string }>('tasks', { status: { $ne: 'done' }, type: { $ne: 'Inspection' } })
  const hasTask = new Set(openTasks.map((t) => t.roomId))
  let created = 0
  for (const r of stillIn) {
    if (!r.roomId || hasTask.has(r.roomId)) continue
    await ctx.tx.update('rooms', { _id: r.roomId as never, hk: { $ne: 'ooo' } }, { $set: { hk: 'dirty' } })
    await ctx.tx.insert('tasks', { id: newId('t_'), roomId: r.roomId, type: 'Stay-over', assignee: '', status: 'todo', date: next, createdAt: nowISO() })
    created++
  }
  const advanced = await ctx.tx.update('settings', {
    _id: 'main' as never, businessDate: bd, 'auditLease.token': token,
  }, { $set: { businessDate: next, lastAuditDate: bd }, $unset: { auditLease: '' } })
  if (!advanced) fail('The closeout could not be confirmed. Refresh before trying again.')
  ctx.tx.touched.add('reservations')

  ctx.log(
    'System',
    'Night audit closed',
    `Business date ${bd} closed · ${posted} room charges posted · ${noShows.length} no-shows released · ${created} stay-over tasks created`,
    bd,
    ctx.user.id,
  )

  if (ctx.settings.dailyReportEmail && ctx.settings.notifyEmail) {
    const occ = stat.roomsAvailable ? stat.roomsSold / stat.roomsAvailable : 0
    const adr = stat.roomsSold ? roomRevenue / stat.roomsSold : 0
    const mail = emails.hotelAlert(ctx.settings.hotel, `Daily report · ${fmtDate(bd, 'EEE d MMM yyyy')}`, [
      ['Occupancy', `${pct(occ, 1)} (${stat.roomsSold} of ${stat.roomsAvailable})`],
      ['ADR', naira(adr)],
      ['RevPAR', naira(stat.roomsAvailable ? roomRevenue / stat.roomsAvailable : 0)],
      ['Room revenue', naira(roomRevenue)],
      ['Food & beverage', naira(fnbRevenue)],
      ['Other', naira(otherRevenue)],
      ['Total net revenue', nairaCompact(roomRevenue + fnbRevenue + otherRevenue)],
      ['Arrivals / departures', `${arrivals} / ${departures}`],
      ['No-shows', String(noShows.length)],
    ], 'Figures are net of VAT and service charge.')
    const to = ctx.settings.notifyEmail
    ctx.after(() => sendMail({ to, ...mail }))
  }
  return { posted, noShows: noShows.length, next }
}
