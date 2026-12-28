import { MANUAL_METHODS, needsPosApproval, outletLabel, servesOutlet } from '@/lib/types'
import 'server-only'
import { canManageHousekeeping } from '../../permissions'
import { checkMaintenanceAssignee, queueTurnover } from './housekeeping'
import { z } from 'zod'
import { lagosTime, nowISO } from '../../dates'
import { INSPECTION_CHECKLIST } from '../../defaults'
import { naira, plural } from '../../format'
import { withTaxes } from '../../pricing'
import type { MaintenanceTicket, MenuItem, PosTicket, Reservation, Room, StaffUser, StockItem, Task, TaskType } from '../../types'
import { managerByPin } from '../auth'
import { newId } from '../db'
import { emails, sendMail } from '../mailer'
import { storeImage } from '../uploads'
import { def, fail, getRes, guestName, mustGet, taxes, type Ctx } from './context'

const roomNumber = async (ctx: Ctx, roomId: string) => (await mustGet<Room>(ctx, 'rooms', roomId, 'Room')).number

async function checkAssignee(ctx: Ctx, type: TaskType, id: string) {
  if (!id) return
  const staff = await mustGet<StaffUser>(ctx, 'staff', id, 'Staff member')
  if (!staff.active || (!canManageHousekeeping(staff.role) && (type === 'Inspection' || staff.role !== 'housekeeping'))) {
    fail('Choose an active housekeeping team member. Only housekeeping supervisors and managers can inspect rooms.')
  }
}

async function blockRoom(ctx: Ctx, roomId: string, issue: string) {
  const room = await mustGet<Room>(ctx, 'rooms', roomId, 'Room')
  const inHouse = await ctx.tx.find<Reservation>('reservations', { roomId, status: 'checked_in' }, { limit: 1 })
  if (inHouse.length) fail(`Room ${room.number} is occupied. Move the guest before taking it out of order.`)
  await ctx.tx.set('rooms', roomId, { hk: 'ooo', oooReason: issue })
  return room
}

function inHappyHour(ctx: Ctx) {
  const h = ctx.settings.pos.happyHour
  if (!h.enabled) return false
  const t = lagosTime()
  return t >= h.start && t < h.end
}

/** Applies the happy-hour discount to bar lines and returns the net. */
function ticketNet(ctx: Ctx, lines: PosTicket['lines'], hh = inHappyHour(ctx)) {
  const pct = ctx.settings.pos.happyHour.percent
  let net = 0
  for (const l of lines) net += Math.round(l.qty * (hh && l.station === 'Bar' ? l.price * (1 - pct / 100) : l.price))
  return { net, happyHour: hh && lines.some((l) => l.station === 'Bar') }
}

async function deductStock(ctx: Ctx, t: PosTicket) {
  const menu = await ctx.tx.find<MenuItem>('menu', { _id: { $in: t.lines.map((l) => l.itemId) as never[] } })
  const totals = new Map<string, number>()
  for (const l of t.lines) for (const r of menu.find((m) => m.id === l.itemId)?.recipe ?? []) totals.set(r.stockId, (totals.get(r.stockId) ?? 0) + r.qty * l.qty)
  for (const [stockId, qty] of totals) {
    const item = await ctx.tx.get<StockItem>('stock', stockId)
    if (!item) continue
    const amount = Math.round(qty * 100) / 100
    await ctx.tx.update('stock', { _id: stockId as never }, { $inc: { onHand: -amount } })
    await ctx.tx.insert('movements', { id: newId('mv_'), at: nowISO(), date: ctx.today, stockId, item: item.name, kind: 'Sale', qty: -amount, store: item.store, note: `Check #${t.number}`, by: ctx.user.id, ref: `#${t.number}` })
  }
}

const lineSchema = z.object({ itemId: z.string(), name: z.string(), qty: z.number().int().min(1).max(200), price: z.number().int().min(0), station: z.enum(['Kitchen', 'Bar']), sent: z.number().int().optional() })

export const operationsCommands = {
  /* ── Housekeeping ── */
  'task.start': def({
    screens: ['housekeeping'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const t = await mustGet<Task>(ctx, 'tasks', id, 'Task')
      if (t.status !== 'todo') return
      if (t.type === 'Inspection') fail('Use the inspection checklist.')
      if ((await mustGet<Room>(ctx, 'rooms', t.roomId, 'Room')).hk === 'ooo') fail('Return the room to service first.')
      await ctx.tx.set('tasks', id, { status: 'in_progress', startedAt: nowISO() })
      ctx.log('Housekeeping', 'Cleaning started', `Room ${await roomNumber(ctx, t.roomId)} · ${t.type}`)
    },
  }),

  'task.complete': def({
    screens: ['housekeeping'],
    schema: z.object({ id: z.string(), checklist: z.array(z.object({ item: z.string(), done: z.boolean() })).optional(), photos: z.array(z.string()).max(4).optional() }),
    async run(ctx, { id, checklist, photos }) {
      const t = await mustGet<Task>(ctx, 'tasks', id, 'Task')
      if (t.status === 'done') return
      const room = await mustGet<Room>(ctx, 'rooms', t.roomId, 'Room')
      if (room.hk === 'ooo') fail('Return the room to service first.')
      if (t.type === 'Inspection' && room.hk === 'dirty') fail('Complete cleaning before inspection.')
      if (t.type !== 'Inspection' && t.status !== 'in_progress') fail('Start cleaning first.')
      const urls: string[] = []
      for (const p of photos ?? []) urls.push(p.startsWith('data:') ? await storeImage(p, 'inspections') : p)
      if (t.type === 'Inspection' && (!checklist || checklist.length !== INSPECTION_CHECKLIST.length || INSPECTION_CHECKLIST.some(item => !checklist.some(c => c.item === item && c.done)))) fail('Tick every checklist item before passing the inspection, or report what is wrong.')
      await ctx.tx.set('tasks', id, { status: 'done', assignee: t.type === 'Inspection' ? ctx.user.id : t.assignee || ctx.user.id, doneAt: nowISO(), startedAt: t.startedAt ?? nowISO(), checklist: checklist ?? t.checklist, photos: urls.length ? urls : t.photos })
      await ctx.tx.set('rooms', room.id, { hk: t.type === 'Inspection' ? 'inspected' : 'clean' })
      ctx.log('Housekeeping', t.type === 'Inspection' ? 'Inspection passed' : 'Room cleaned', `Room ${room.number} is now ${t.type === 'Inspection' ? 'inspected and ready' : 'clean'}`)
    },
  }),

  'task.create': def({
    screens: ['housekeeping'],
    schema: z.object({ roomId: z.string(), type: z.enum(['Departure clean', 'Stay-over', 'Inspection', 'Deep clean']), assignee: z.string(), note: z.string().max(300).optional() }),
    async run(ctx, p) {
      const no = await roomNumber(ctx, p.roomId)
      await checkAssignee(ctx, p.type, p.assignee)
      const task: Task = { id: newId('t_'), roomId: p.roomId, type: p.type as TaskType, assignee: p.assignee, status: 'todo', date: ctx.today, createdAt: nowISO(), note: p.note || undefined, checklist: p.type === 'Inspection' ? INSPECTION_CHECKLIST.map((item) => ({ item, done: false })) : undefined }
      await ctx.tx.insert('tasks', task)
      ctx.log('Housekeeping', 'Task assigned', `Room ${no} · ${p.type}`)
    },
  }),

  'task.assign': def({
    screens: ['housekeeping'],
    schema: z.object({ id: z.string(), assignee: z.string() }),
    async run(ctx, { id, assignee }) {
      const t = await mustGet<Task>(ctx, 'tasks', id, 'Task')
      if (t.status === 'done') fail('Completed assignments cannot be changed.')
      await checkAssignee(ctx, t.type, assignee)
      await ctx.tx.set('tasks', id, { assignee })
      ctx.log('Housekeeping', 'Task reassigned', `Room ${await roomNumber(ctx, t.roomId)} · ${t.type}`)
    },
  }),

  'room.setHk': def({
    screens: ['housekeeping'],
    schema: z.object({ roomId: z.string(), hk: z.literal('dirty') }),
    async run(ctx, { roomId, hk }) {
      const room = await mustGet<Room>(ctx, 'rooms', roomId, 'Room')
      if (room.hk === 'ooo') fail(`Room ${room.number} is out of order. Return it to service first.`)
      await ctx.tx.set('rooms', roomId, { hk })
      const open = await ctx.tx.find('tasks', { roomId, type: { $ne: 'Inspection' }, status: { $ne: 'done' } }, { limit: 1 })
      if (!open.length) await ctx.tx.insert('tasks', { id: newId('t_'), roomId, type: 'Departure clean', assignee: '', status: 'todo', date: ctx.today, createdAt: nowISO() })
      ctx.log('Housekeeping', 'Room status changed', `Room ${room.number} marked ${hk}`)
    },
  }),

  'minibar.post': def({
    screens: ['housekeeping'],
    schema: z.object({ roomId: z.string(), items: z.number().int().min(1).max(30), amount: z.number().int().positive() }),
    async run(ctx, { roomId, items, amount }) {
      const [res] = await ctx.tx.find<Reservation>('reservations', { roomId, status: 'checked_in' }, { limit: 1 })
      if (!res) fail('No guest in this room to charge.')
      const no = await roomNumber(ctx, roomId)
      await ctx.tx.insert('charges', { id: newId('c_'), resId: res!.id, date: ctx.today, time: nowISO(), dept: 'Minibar', desc: `Minibar · ${plural(items, 'item')}`, amount, by: ctx.user.id })
      ctx.log('Billing', 'Charge posted', `Minibar: ${plural(items, 'item')} ${naira(amount)} · Room ${no}`, res!.code)
    },
  }),

  /* ── Maintenance ── */
  'maintenance.report': def({
    screens: ['housekeeping', 'maintenance', 'front-desk'],
    schema: z.object({ roomId: z.string().optional(), area: z.string().max(80).optional(), issue: z.string().min(3).max(300), blocksRoom: z.boolean(), priority: z.enum(['low', 'normal', 'urgent']).default('normal'), photo: z.string().optional() }),
    async run(ctx, p) {
      let where = p.area || 'Public area'
      if (p.roomId) {
        const room = p.blocksRoom ? await blockRoom(ctx, p.roomId, p.issue) : await mustGet<Room>(ctx, 'rooms', p.roomId, 'Room')
        where = `Room ${room.number}`
      }
      const photos = p.photo ? [await storeImage(p.photo, 'maintenance')] : undefined
      const ticket: MaintenanceTicket = { id: newId('mt_'), roomId: p.roomId, area: p.area, issue: p.issue, blocksRoom: p.blocksRoom && !!p.roomId, status: 'open', priority: p.priority, createdAt: nowISO(), createdBy: ctx.user.id, photos }
      await ctx.tx.insert('maintenance', ticket)
      ctx.log('Maintenance', p.blocksRoom && p.roomId ? 'Room out of order' : 'Fault reported', `${where}: ${p.issue}${p.blocksRoom && p.roomId ? ' · room blocked from sale' : ''}`)
      if (ctx.settings.notifyEmail && (p.priority === 'urgent' || p.blocksRoom)) {
        const mail = emails.hotelAlert(ctx.settings.hotel, 'Maintenance alert', [['Where', where], ['Issue', p.issue], ['Priority', p.priority], ['Reported by', ctx.user.name]], p.blocksRoom ? 'The room is blocked from sale until it is returned to service.' : '')
        const to = ctx.settings.notifyEmail
        ctx.after(() => sendMail({ to, ...mail }))
      }
      return { ticket }
    },
  }),

  'maintenance.update': def({
    screens: ['maintenance'],
    schema: z.object({ id: z.string(), status: z.enum(['open', 'in_progress', 'resolved']).optional(), assignee: z.string().optional(), priority: z.enum(['low', 'normal', 'urgent']).optional(), resolution: z.string().max(300).optional() }),
    async run(ctx, { id, ...p }) {
      const t = await mustGet<MaintenanceTicket>(ctx, 'maintenance', id, 'Ticket')
      if (p.assignee) await checkMaintenanceAssignee(ctx, p.assignee)
      const set: Partial<MaintenanceTicket> = { ...p }
      if (p.assignee === '') delete set.assignee
      if (p.status === 'resolved') {
        set.resolvedAt = nowISO()
        if (t.blocksRoom && t.roomId) {
          const room = await mustGet<Room>(ctx, 'rooms', t.roomId, 'Room')
          if (room.hk === 'ooo') {
            await ctx.tx.set('rooms', room.id, { hk: 'dirty' }, ['oooReason'])
            await queueTurnover(ctx, room.id, 'Back from maintenance — full clean before sale.')
            ctx.log('Maintenance', 'Returned to service', `Room ${room.number} repaired · sent to housekeeping`)
          }
        }
      }
      await ctx.tx.set('maintenance', id, set, p.assignee === '' ? ['assignee'] : undefined)
      ctx.log('Maintenance', 'Ticket updated', `${t.issue} · ${p.status ?? 'details changed'}${p.resolution ? ` · ${p.resolution}` : ''}`)
    },
  }),

  'room.returnToService': def({
    screens: ['maintenance'],
    roles: ['manager', 'housekeeping_supervisor'],
    schema: z.object({ roomId: z.string() }),
    async run(ctx, { roomId }) {
      const room = await mustGet<Room>(ctx, 'rooms', roomId, 'Room')
      if (room.hk !== 'ooo') fail(`Room ${room.number} is not out of order.`)
      await ctx.tx.set('rooms', roomId, { hk: 'dirty' }, ['oooReason'])
      await ctx.tx.update('maintenance', { roomId, status: { $ne: 'resolved' } }, { $set: { status: 'resolved', resolvedAt: nowISO() } }, true)
      await queueTurnover(ctx, roomId, 'Back from maintenance — full clean before sale.')
      ctx.log('Maintenance', 'Returned to service', `Room ${room.number} repaired · sent to housekeeping`)
    },
  }),

  'preventive.done': def({
    screens: ['maintenance'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const job = await mustGet<{ title: string }>(ctx, 'preventive', id, 'Job')
      await ctx.tx.set('preventive', id, { lastDone: ctx.today })
      ctx.log('Maintenance', 'Preventive job done', job.title)
    },
  }),

  /* ── Restaurant & bar ── */
  'pos.save': def({
    screens: ['pos'],
    schema: z.object({ id: z.string().optional(), outlet: z.enum(['Restaurant', 'Bar', 'Inside bar', 'Room service']), table: z.string().max(10).optional(), lines: z.array(lineSchema).max(80), send: z.boolean().optional() }),
    async run(ctx, p) {
      if (!p.lines.length) fail('The ticket is empty.')
      const existing = p.id ? await mustGet<PosTicket>(ctx, 'tickets', p.id, 'Check') : null
      if (existing && existing.status !== 'open') fail('This check is already closed.')
      if (existing && existing.outlet !== p.outlet) fail('A check cannot change outlets.')
      if (new Set(p.lines.map(l => l.itemId)).size !== p.lines.length) fail('Combine duplicate items into one line.')
      // Only pos.void may reduce a saved order. Never trust client-supplied sent counts.
      for (const saved of existing?.lines ?? []) {
        const next = p.lines.find(l => l.itemId === saved.itemId)
        if (!next || next.qty < saved.qty) fail('Use the cancellation action to reduce a saved order.')
      }
      const menu = await ctx.tx.find<MenuItem>('menu', { _id: { $in: p.lines.map(l => l.itemId) as never[] } })
      for (const line of p.lines) {
        const item = menu.find(m => m.id === line.itemId)
        if (!item || item.station !== line.station || !servesOutlet(item, p.outlet)) return fail('Choose an item from the selected outlet menu.')
        // Allow a saved quantity to be settled after the menu changes.
        const saved = existing?.lines.find(l => l.itemId === line.itemId)
        if (saved && line.qty <= saved.qty && line.price === saved.price && line.name === saved.name) continue
        if (!item.active) fail('This item is no longer available.')
        if (item.price !== line.price || item.name !== line.name) fail('The menu has changed. Remove this item and add it again at the current price.')
      }
      const { net, happyHour } = ticketNet(ctx, p.lines)
      const lines = p.lines.map(l => ({
        ...l, sent: p.send ? l.qty : existing?.lines.find(old => old.itemId === l.itemId)?.sent ?? 0,
      }))
      let ticket: PosTicket
      if (p.id && existing) {
        ticket = { ...existing, outlet: p.outlet, table: p.table, lines, net, happyHour }
        await ctx.tx.set('tickets', p.id, { outlet: p.outlet, table: p.table, lines, net, happyHour })
      } else {
        const number = await ctx.tx.counter('check', 1043)
        ticket = { id: newId('tk_'), number, outlet: p.outlet, table: p.table, lines, net, status: 'open', at: nowISO(), by: ctx.user.id, date: ctx.today, happyHour }
        await ctx.tx.insert('tickets', ticket)
      }
      if (p.send) {
        const stations = [...new Set(p.lines.filter((l) => l.qty > (existing?.lines.find(old => old.itemId === l.itemId)?.sent ?? 0)).map((l) => l.station))]
        ctx.log('POS', 'Order sent', `Check #${ticket.number} · ${stations.map((s) => `${s} ticket`).join(' + ') || 'no new items'} · ${outletLabel(p.outlet)}${p.table ? ` table ${p.table}` : ''}`, `#${ticket.number}`)
      }
      return { ticket }
    },
  }),

  'pos.settle': def({
    screens: ['pos'],
    schema: z.object({ id: z.string(), payments: z.array(z.object({ method: z.enum(MANUAL_METHODS), amount: z.number().int().positive() })).min(1).max(4) }),
    async run(ctx, { id, payments }) {
      const t = await mustGet<PosTicket>(ctx, 'tickets', id, 'Check')
      if (t.status !== 'open') fail('This check is already closed.')
      const due = withTaxes(t.net, taxes(ctx.settings)).total
      const paid = payments.reduce((s, p) => s + p.amount, 0)
      if (paid < due) fail(`${naira(due - paid)} still to pay.`)
      const settlement = payments.length > 1 ? 'Split' : payments[0]!.method
      await ctx.tx.set('tickets', id, { status: 'settled', settlement, payments, closedAt: nowISO() })
      await deductStock(ctx, t)
      ctx.log('POS', 'Bill settled', `Check #${t.number} · ${outletLabel(t.outlet)}${t.table ? ` table ${t.table}` : ''} · ${naira(due)} · ${payments.map((p) => `${p.method} ${naira(p.amount)}`).join(' + ')}`, `#${t.number}`)
      return { change: paid - due }
    },
  }),

  'pos.postToRoom': def({
    screens: ['pos'],
    schema: z.object({ id: z.string(), resId: z.string(), surname: z.string() }),
    async run(ctx, { id, resId, surname }) {
      const t = await mustGet<PosTicket>(ctx, 'tickets', id, 'Check')
      if (t.status !== 'open') fail('This check is already closed.')
      const res = await getRes(ctx, resId)
      if (res.status !== 'checked_in') fail('Choose an in-house guest to charge.')
      const name = await guestName(ctx, res.guestId)
      if (name.split(' ').slice(1).join(' ').toLowerCase() !== surname.trim().toLowerCase()) fail("Surname doesn't match the guest in this room.")
      const items = t.lines.reduce((s, l) => s + l.qty, 0)
      await ctx.tx.insert('charges', { id: newId('c_'), resId, date: ctx.today, time: nowISO(), dept: t.outlet === 'Bar' || t.outlet === 'Inside bar' ? 'Bar' : t.outlet === 'Room service' ? 'Room service' : 'Restaurant', desc: `${outletLabel(t.outlet)} · Check #${t.number} (${plural(items, 'item')})`, amount: t.net, by: ctx.user.id, ref: `#${t.number}` })
      await ctx.tx.set('tickets', id, { status: 'posted', settlement: 'Room', resId, closedAt: nowISO() })
      await deductStock(ctx, t)
      const room = res.roomId ? await roomNumber(ctx, res.roomId) : '—'
      ctx.log('POS', 'Posted to room', `Check #${t.number} · ${naira(t.net)} net posted to Room ${room} (${name})`, res.code)
      return { room, guest: name }
    },
  }),

  'pos.void': def({
    screens: ['pos'],
    schema: z.object({
      id: z.string(), reason: z.string().trim().min(3).max(200), pin: z.string().optional(),
      reduction: z.object({ itemId: z.string(), expectedQty: z.number().int().positive() }).optional(),
    }),
    async run(ctx, { id, reason, pin, reduction }) {
      const t = await mustGet<PosTicket>(ctx, 'tickets', id, 'Check')
      if (t.status !== 'open') fail('Only open checks can be voided.')
      let approval = ''
      if (needsPosApproval(ctx.user.role, t.outlet, t.lines, ctx.settings.approvals.voidNeedsApproval)) {
        const manager = pin ? await managerByPin(pin) : null
        if (!manager || manager.id === ctx.user.id) return fail('A manager must enter their own valid PIN. The order is unchanged.')
        approval = ' / approved by ' + manager.name + ' (' + manager.id + ')'
      }
      const detail = 'Check #' + t.number + ' / ' + outletLabel(t.outlet)
      if (reduction) {
        const line = t.lines.find(l => l.itemId === reduction.itemId)
        if (!line || line.qty !== reduction.expectedQty) return fail('This order changed. Reopen the check before cancelling.')
        const qty = line.qty - 1
        const lines = t.lines.map(l => l !== line ? l : { ...l, qty, sent: Math.min(qty, l.sent ?? 0) }).filter(l => l.qty > 0)
        if (!lines.length) return fail('Void the whole check to cancel its last item.')
        const totals = ticketNet(ctx, lines, !!t.happyHour)
        await ctx.tx.set('tickets', id, { lines, ...totals })
        ctx.log('POS', 'Item cancelled', detail + ' / ' + line.name + ' (' + line.qty + ' to ' + qty + ') / ' + reason + approval, '#' + t.number)
        return { ticket: { ...t, lines, ...totals } }
      }
      await ctx.tx.set('tickets', id, { status: 'void', closedAt: nowISO() })
      ctx.log('POS', 'Check voided', detail + ' / ' + naira(t.net) + ' / ' + reason + approval, '#' + t.number)
    },
  }),

  'pos.reprint': def({
    screens: ['pos'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const t = await mustGet<PosTicket>(ctx, 'tickets', id, 'Check')
      await ctx.tx.set('tickets', id, { reprints: (t.reprints ?? 0) + 1 })
      ctx.log('POS', 'Receipt reprinted', `Check #${t.number} · reprint ${(t.reprints ?? 0) + 1}`, `#${t.number}`)
    },
  }),
}
