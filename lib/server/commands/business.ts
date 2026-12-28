import { MANUAL_METHODS } from '@/lib/types'
import 'server-only'
import { checkMaintenanceAssignee } from './housekeeping'
import { z } from 'zod'
import { fmtDate, nowISO } from '../../dates'
import { naira, plural } from '../../format'
import type { Screen } from '../../permissions'
import type { Module, PayrollRun, PurchaseOrder, ServiceBooking, ServiceItem, StaffUser, StockItem, StockMovement, StoreName } from '../../types'
import { barStore, STORES } from '../../types'
import { newId } from '../db'
import { env } from '../env'
import { emails, sendMail } from '../mailer'
import { canAccess, canManageHousekeeping, SUPERVISOR_TEAMS } from '../../permissions'
import type { MenuItem } from '../../types'
import { def, fail, getRes, mustGet, isoDate } from './context'

const draftOrder = z.object({ supplier: z.string().min(2).max(80), lines: z.array(z.object({ stockId: z.string(), qty: z.number().positive(), cost: z.number().int().min(0) })).min(1).max(40), note: z.string().max(300).optional() })

const storeEnum = z.enum(STORES as [StoreName, ...StoreName[]])

/** Simple records edited through one generic save/delete pair. */
const ENTITIES: Record<string, { coll: string; screens: Screen[]; module: Module; label: string; name: (d: Record<string, unknown>) => string; schema: z.ZodObject }> = {
  stock: {
    coll: 'stock', screens: ['inventory'], module: 'Inventory', label: 'Stock item', name: (d) => String(d.name),
    schema: z.object({ name: z.string().min(2).max(80), store: storeEnum, unit: z.string().max(30), par: z.number().min(0), cost: z.number().int().min(0), supplier: z.string().max(80), category: z.string().max(40).optional(), expiry: z.string().optional() }),
  },
  menu: {
    coll: 'menu', screens: ['pos', 'inventory'], module: 'POS', label: 'Menu item', name: (d) => String(d.name),
    schema: z.object({ name: z.string().min(2).max(80), category: z.string().max(40), station: z.enum(['Kitchen', 'Bar']), insideBar: z.boolean().default(false), price: z.number().int().min(0), active: z.boolean(), recipe: z.array(z.object({ stockId: z.string(), qty: z.number().positive() })).max(12).optional() }),
  },
  service: {
    coll: 'services', screens: ['services'], module: 'Services', label: 'Service', name: (d) => String(d.name),
    schema: z.object({ name: z.string().min(2).max(80), category: z.enum(['Spa', 'Gym', 'Tour', 'Transport', 'Laundry', 'Other']), price: z.number().int().min(0), duration: z.number().int().min(0).optional(), description: z.string().max(300).optional(), active: z.boolean() }),
  },
  expense: {
    coll: 'expenses', screens: ['accounting'], module: 'Accounting', label: 'Expense', name: (d) => `${d.description} ${naira(Number(d.amount))}`,
    schema: z.object({ date: isoDate, category: z.string().max(60), description: z.string().min(2).max(160), amount: z.number().int().positive(), method: z.enum(MANUAL_METHODS), supplier: z.string().max(80).optional() }),
  },
  request: {
    coll: 'requests', screens: ['front-desk', 'housekeeping', 'maintenance', 'guests'], module: 'Front desk', label: 'Guest request', name: (d) => `${d.kind}: ${d.text}`,
    schema: z.object({ resId: z.string().optional(), roomId: z.string().optional(), guestName: z.string().max(80), kind: z.enum(['Request', 'Complaint']), dept: z.enum(['Front desk', 'Housekeeping', 'Maintenance', 'Restaurant', 'Concierge']), text: z.string().min(2).max(400), status: z.enum(['open', 'in_progress', 'resolved']), priority: z.enum(['normal', 'high']), resolution: z.string().max(300).optional() }),
  },
  handover: {
    coll: 'handovers', screens: ['front-desk'], module: 'Front desk', label: 'Daily note', name: () => 'Front desk notes',
    schema: z.object({ note: z.string().min(3).max(2000), cashCounted: z.number().int().min(0).optional() }),
  },
  lostFound: {
    coll: 'lostFound', screens: ['housekeeping'], module: 'Housekeeping', label: 'Lost & found item', name: (d) => String(d.item),
    schema: z.object({ item: z.string().min(2).max(120), location: z.string().max(80), roomId: z.string().optional(), status: z.enum(['held', 'returned', 'disposed']), guestName: z.string().max(80).optional(), note: z.string().max(300).optional() }),
  },
  preventive: {
    coll: 'preventive', screens: ['maintenance'], module: 'Maintenance', label: 'Preventive job', name: (d) => String(d.title),
    schema: z.object({ title: z.string().min(2).max(100), area: z.string().max(80), everyDays: z.number().int().min(1).max(730), lastDone: isoDate, assignee: z.string().optional() }),
  },
  waitlist: {
    coll: 'waitlist', screens: ['reservations', 'front-desk'], module: 'Reservations', label: 'Waitlist entry', name: (d) => `${d.name} · ${d.checkIn}`,
    schema: z.object({ name: z.string().min(2).max(80), phone: z.string().max(30), email: z.string().max(120).optional(), typeId: z.string(), checkIn: isoDate, checkOut: isoDate, adults: z.number().int().min(1).max(8), note: z.string().max(300).optional(), status: z.enum(['waiting', 'offered', 'booked', 'closed']) }),
  },
  incident: {
    coll: 'incidents', screens: ['hr'], module: 'HR', label: 'Staff log entry', name: (d) => `${d.kind}`,
    schema: z.object({ staffId: z.string().optional(), date: isoDate, kind: z.enum(['Commendation', 'Warning', 'Incident']), note: z.string().min(3).max(1000) }),
  },
}

function entityDef(name: string) {
  const e = ENTITIES[name]
  if (!e) fail('Unknown record type.')
  return e!
}

export const businessCommands = {
  'bar.saveStock': def({
    screens: ['pos'],
    schema: z.object({
      insideBar: z.boolean().default(false), id: z.string().optional(), name: z.string().trim().min(2).max(80),
      unit: z.string().trim().min(1).max(30), par: z.number().min(0),
    }),
    async run(ctx, { id, insideBar, ...fields }) {
      if (id) {
        const item = await mustGet<StockItem>(ctx, 'stock', id, 'Stock item')
        if (item.store !== barStore(insideBar)) fail('Only bar stock can be edited here.')
        await ctx.tx.set('stock', id, fields)
      } else {
        await ctx.tx.insert('stock', { id: newId('sto_'), ...fields, store: barStore(insideBar), onHand: 0, cost: 0, supplier: '' })
      }
      ctx.log('Inventory', id ? 'Bar stock updated' : 'Bar stock added', fields.name)
    },
  }),

  'entity.save': def({
    schema: z.object({ entity: z.string(), id: z.string().optional(), data: z.record(z.string(), z.unknown()) }),
    async run(ctx, { entity, id, data }) {
      const e = entityDef(entity)
      if (!e.screens.some((s) => canAccess(ctx.settings.permissions, ctx.user.role, `/staff/${s}`))) fail('Not available for your role.')
      const parsed = e.schema.safeParse(data)
      if (!parsed.success) fail(`Check the form: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`)
      const clean = parsed.data as Record<string, unknown>
      if (entity === 'preventive' && clean.assignee) await checkMaintenanceAssignee(ctx, String(clean.assignee))
      if (entity === 'request') {
        const before = id ? await mustGet<{ dept: string }>(ctx, 'requests', id, 'Request') : null
        const supervisor = ctx.user.role === 'housekeeping_supervisor'
        if (before?.dept === 'Housekeeping' || clean.dept === 'Housekeeping') {
          if (!canManageHousekeeping(ctx.user.role) && (id || clean.status !== 'open' || clean.resolution)) fail('Only housekeeping supervisors and managers can manage this request.')
        }
        if (supervisor && (!SUPERVISOR_TEAMS.some(team => team === clean.dept) || (before && before.dept !== clean.dept))) {
          fail('Choose a housekeeping or maintenance request and keep its original team.')
        }
      }
      if (entity === 'stock' && id) {
        const old = await mustGet<StockItem>(ctx, 'stock', id, 'Stock item')
        if (old.store !== clean.store && [old.store, clean.store].some(s => s === 'Bar store' || s === 'Inside bar store')) fail('Use a transfer to move bar stock.')
      }
      if (entity === 'menu') {
        const inventory = canAccess(ctx.settings.permissions, ctx.user.role, '/staff/inventory')
        const before = id ? await mustGet<MenuItem>(ctx, 'menu', id, 'Menu item') : null
        if (!inventory && (clean.station !== 'Bar' || (before && before.station !== 'Bar'))) fail('Only bar items can be edited here.')
        const recipe = clean.recipe as MenuItem['recipe']
        const inside = clean.insideBar === true
        if ((inside && clean.station !== 'Bar') || (before && !!before.insideBar !== inside)) fail('Create a separate menu item for the other bar.')
        if (recipe?.length) {
          for (const line of recipe ?? []) {
            const ingredient = await mustGet<StockItem>(ctx, 'stock', line.stockId, 'Ingredient')
            if (clean.station === 'Bar' && ingredient.store !== barStore(inside)) fail('Only bar ingredients from this bar can be linked here.')
            if (clean.station === 'Kitchen' && ['Bar store', 'Inside bar store'].includes(ingredient.store)) fail('Use kitchen ingredients for shared dishes.')
          }
        }
      }
      if (id) {
        await mustGet(ctx, e.coll, id, e.label)
        const extra: Record<string, unknown> = {}
        if (entity === 'request' && clean.status === 'resolved') extra.resolvedAt = nowISO()
        if (entity === 'lostFound' && clean.status === 'returned') extra.returnedAt = nowISO()
        await ctx.tx.set(e.coll, id, { ...clean, ...extra })
        ctx.log(e.module, `${e.label} updated`, e.name(clean))
        return { id }
      }
      const newIdv = newId(`${entity.slice(0, 3)}_`)
      const base: Record<string, unknown> = { ...clean }
      if (entity === 'request') Object.assign(base, { createdAt: nowISO(), createdBy: ctx.user.id })
      if (entity === 'handover') Object.assign(base, { businessDate: ctx.today, at: nowISO(), by: ctx.user.id })
      if (entity === 'lostFound') Object.assign(base, { foundAt: nowISO(), foundBy: ctx.user.id })
      if (entity === 'expense' || entity === 'incident') Object.assign(base, { by: ctx.user.id })
      if (entity === 'event' || entity === 'waitlist') Object.assign(base, { createdAt: nowISO() })
      if (entity === 'stock') Object.assign(base, { onHand: 0 })
      await ctx.tx.insert(e.coll, { id: newIdv, ...base })
      ctx.log(e.module, `${e.label} added`, e.name(clean))
      return { id: newIdv }
    },
  }),

  'entity.delete': def({
    schema: z.object({ entity: z.string(), id: z.string() }),
    async run(ctx, { entity, id }) {
      const e = entityDef(entity)
      if (ctx.user.role !== 'manager' && !['request', 'waitlist', 'lostFound'].includes(entity)) fail('Only a manager can delete records.')
      const doc = await mustGet<Record<string, unknown>>(ctx, e.coll, id, e.label)
      if (!e.screens.some(s => canAccess(ctx.settings.permissions, ctx.user.role, '/staff/' + s))) fail('Not available for your role.')
      if (entity === 'request' && ctx.user.role !== 'manager' && (ctx.user.role === 'housekeeping_supervisor'
        ? !SUPERVISOR_TEAMS.some(team => team === doc.dept)
        : doc.dept === 'Housekeeping')) {
        fail('Only the responsible team can delete this request.')
      }
      await ctx.tx.remove(e.coll, id)
      ctx.log(e.module, `${e.label} deleted`, e.name(doc))
    },
  }),

  /* ── Inventory ── */
  'stock.move': def({
    screens: ['inventory', 'pos'],
    schema: z.object({ stockId: z.string(), kind: z.enum(['Received', 'Issue', 'Transfer', 'Wastage', 'Count']), qty: z.number().min(0).max(100000), toStore: storeEnum.optional(), note: z.string().max(200).optional() }),
    async run(ctx, p) {
      const item = await mustGet<StockItem>(ctx, 'stock', p.stockId, 'Stock item')
      if (!canAccess(ctx.settings.permissions, ctx.user.role, '/staff/inventory') &&
          ((item.store !== 'Bar store' && item.store !== 'Inside bar store') || p.kind === 'Transfer' || p.toStore)) {
        fail('Only bar stock movements without transfers are allowed here.')
      }
      let delta = 0
      if (p.kind === 'Received') delta = p.qty
      else if (p.kind === 'Count') delta = p.qty - item.onHand
      else delta = -p.qty
      if (p.kind !== 'Received' && p.kind !== 'Count' && item.onHand + delta < 0) fail(`Only ${item.onHand} ${item.unit} in stock.`)
      if (p.kind === 'Transfer') {
        if (!p.toStore || p.toStore === item.store) fail('Choose a different store to transfer to.')
        const [target] = await ctx.tx.find<StockItem>('stock', { name: item.name, store: p.toStore }, { limit: 1 })
        if (target) await ctx.tx.update('stock', { _id: target.id as never }, { $inc: { onHand: p.qty } })
        else await ctx.tx.insert('stock', { ...item, id: newId('sto_'), store: p.toStore, onHand: p.qty })
      }
      await ctx.tx.update('stock', { _id: item.id as never }, { $inc: { onHand: delta } })
      const mv: StockMovement = { id: newId('mv_'), at: nowISO(), date: ctx.today, stockId: item.id, item: item.name, kind: p.kind, qty: delta, store: item.store, toStore: p.toStore, note: p.note, by: ctx.user.id }
      await ctx.tx.insert('movements', mv)
      ctx.log('Inventory', p.kind === 'Count' ? 'Stock counted' : `Stock ${p.kind.toLowerCase()}`, `${item.name}: ${delta >= 0 ? '+' : ''}${delta} ${item.unit}${p.kind === 'Count' ? ` (variance vs system)` : ''}${p.toStore ? ` → ${p.toStore}` : ''}${p.note ? ` · ${p.note}` : ''}`)
    },
  }),

  'po.create': def({
    screens: ['inventory'],
    schema: z.union([draftOrder, z.object({ orders: z.array(draftOrder).min(1).max(200) })]),
    async run(ctx, payload) {
      const orders = 'orders' in payload ? payload.orders : [payload]
      const ids = orders.flatMap(o => o.lines.map(l => l.stockId))
      const items = await ctx.tx.find<StockItem>('stock', { _id: { $in: ids as never[] } })
      const rows: [string, string][] = []
      const numbers: string[] = []
      let total = 0
      for (const p of orders) {
        const subtotal = p.lines.reduce((sum, l) => sum + l.qty * l.cost, 0)
        total += subtotal
        const number = `PO-${String(await ctx.tx.counter('po', 300)).padStart(6, '0')}`
        numbers.push(number)
        rows.push([`${number} · ${p.supplier}`, naira(subtotal)])
        for (const line of p.lines) {
          const item = items.find(i => i.id === line.stockId)
          if (!item) return fail('Stock item missing. Refresh inventory.')
          if ('orders' in payload && (item.supplier !== p.supplier || item.cost !== line.cost ||
            item.onHand >= item.par || Math.ceil(item.par * 2 - item.onHand) !== line.qty)) {
            return fail('Stock changed. Refresh inventory and review the orders again.')
          }
          rows.push([`${item.name} · ${item.store} (${item.unit})`,
            `On hand ${item.onHand} · Par ${item.par} · Short ${Math.max(0, item.par - item.onHand)} · Order ${line.qty} × ${naira(line.cost)} = ${naira(line.qty * line.cost)}`])
        }
        const po: PurchaseOrder = { id: newId('po_'), number, supplier: p.supplier, lines: p.lines.map((l) => ({ ...l, name: items.find((i) => i.id === l.stockId)?.name ?? l.stockId })), status: 'draft', createdAt: nowISO(), createdBy: ctx.user.id, note: p.note }
        await ctx.tx.insert('purchaseOrders', po)
        ctx.log('Inventory', 'Purchase order drafted', `${number} · ${p.supplier} · ${plural(p.lines.length, 'line')} · ${naira(subtotal)}`)
      }
      const mail = emails.hotelAlert(ctx.settings.hotel, 'Inventory shortage and draft purchase orders', [
        ['Prepared by', ctx.user.name], ['Business date', ctx.today], ['Estimated total', naira(total)], ...rows,
      ], 'Short is the quantity needed to reach par. Suggested orders replenish to twice par. Review open orders in Inventory before contacting suppliers.')
      const to = process.env.ADMIN_EMAIL?.trim() || ctx.settings.notifyEmail || env.admin.email
      ctx.after(() => sendMail({ to, ...mail }))
      return { number: numbers[0], numbers }
    },
  }),

  'po.status': def({
    screens: ['inventory'],
    schema: z.object({ id: z.string(), status: z.enum(['sent', 'cancelled']) }),
    async run(ctx, { id, status }) {
      const po = await mustGet<PurchaseOrder>(ctx, 'purchaseOrders', id, 'Purchase order')
      if (po.status === 'received') fail('This order has been received.')
      await ctx.tx.set('purchaseOrders', id, { status })
      ctx.log('Inventory', status === 'sent' ? 'Purchase order sent' : 'Purchase order cancelled', `${po.number} · ${po.supplier}`)
    },
  }),

  'po.receive': def({
    screens: ['inventory'],
    schema: z.object({ id: z.string(), received: z.array(z.object({ stockId: z.string(), qty: z.number().min(0) })) }),
    async run(ctx, { id, received }) {
      const po = await mustGet<PurchaseOrder>(ctx, 'purchaseOrders', id, 'Purchase order')
      if (po.status === 'received' || po.status === 'cancelled') fail('This order is closed.')
      for (const r of received) {
        if (r.qty <= 0) continue
        const item = await ctx.tx.get<StockItem>('stock', r.stockId)
        if (!item) continue
        const line = po.lines.find((l) => l.stockId === r.stockId)
        await ctx.tx.update('stock', { _id: r.stockId as never }, { $inc: { onHand: r.qty }, ...(line ? { $set: { cost: line.cost } } : {}) })
        await ctx.tx.insert('movements', { id: newId('mv_'), at: nowISO(), date: ctx.today, stockId: r.stockId, item: item.name, kind: 'Received', qty: r.qty, store: item.store, note: `GRN against ${po.number}`, by: ctx.user.id, ref: po.number })
      }
      await ctx.tx.set('purchaseOrders', id, { status: 'received', receivedAt: nowISO(), lines: po.lines.map((l) => ({ ...l, received: received.find((r) => r.stockId === l.stockId)?.qty ?? 0 })) })
      ctx.log('Inventory', 'Goods received', `${po.number} · ${po.supplier}`)
    },
  }),

  /* ── Services ── */
  'service.book': def({
    screens: ['services', 'front-desk'],
    schema: z.object({ serviceId: z.string(), resId: z.string().optional(), guestName: z.string().min(2).max(80), date: isoDate, time: z.string(), price: z.number().int().min(0).optional() }),
    async run(ctx, p) {
      const s = await mustGet<ServiceItem>(ctx, 'services', p.serviceId, 'Service')
      const booking: ServiceBooking = { id: newId('sb_'), serviceId: s.id, name: s.name, resId: p.resId, guestName: p.guestName, date: p.date, time: p.time, price: p.price ?? s.price, status: 'booked', createdAt: nowISO(), by: ctx.user.id }
      await ctx.tx.insert('serviceBookings', booking)
      ctx.log('Services', 'Service booked', `${s.name} · ${p.guestName} · ${fmtDate(p.date)} ${p.time}`)
    },
  }),

  'service.complete': def({
    screens: ['services', 'front-desk'],
    schema: z.object({ id: z.string(), status: z.enum(['done', 'cancelled']), postToRoom: z.boolean().optional() }),
    async run(ctx, { id, status, postToRoom }) {
      const b = await mustGet<ServiceBooking>(ctx, 'serviceBookings', id, 'Booking')
      if (b.status !== 'booked') fail('This booking is closed.')
      let posted = false
      if (status === 'done' && postToRoom && b.resId) {
        const res = await getRes(ctx, b.resId)
        if (res.status !== 'checked_in') fail('The guest is no longer in house. Take payment directly.')
        const s = await ctx.tx.get<ServiceItem>('services', b.serviceId)
        const dept = s?.category === 'Spa' || s?.category === 'Gym' ? 'Spa' : s?.category === 'Transport' ? 'Transport' : s?.category === 'Laundry' ? 'Laundry' : 'Other'
        await ctx.tx.insert('charges', { id: newId('c_'), resId: res.id, date: ctx.today, time: nowISO(), dept, desc: b.name, amount: b.price, by: ctx.user.id })
        posted = true
      }
      await ctx.tx.set('serviceBookings', id, { status, posted })
      ctx.log('Services', status === 'done' ? 'Service completed' : 'Service cancelled', `${b.name} · ${b.guestName}${posted ? ` · ${naira(b.price)} posted to room` : ''}`)
    },
  }),

  /* ── HR ── */
  'payroll.generate': def({
    screens: ['hr'],
    roles: ['manager'],
    schema: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }),
    async run(ctx, { month }) {
      const existing = await ctx.tx.find<PayrollRun>('payroll', { month }, { limit: 1 })
      if (existing[0]?.status === 'approved') fail(`Payroll for ${month} is already approved.`)
      const staff = await ctx.tx.find<StaffUser>('staff', { active: { $ne: false } })
      const lines = staff.map((s) => {
        const basic = s.salary ?? 0
        const allowances = Math.round(basic * 0.1)
        const pension = Math.round((basic + allowances) * 0.08)
        const paye = Math.round(Math.max(0, basic + allowances - 66_667) * 0.11)
        return { staffId: s.id, name: s.name, basic, allowances, deductions: pension + paye, net: basic + allowances - pension - paye }
      })
      const run: PayrollRun = { id: existing[0]?.id ?? newId('pay_'), month, lines, status: 'draft', createdAt: nowISO(), createdBy: ctx.user.id }
      if (existing[0]) await ctx.tx.set('payroll', run.id, { lines, createdAt: run.createdAt })
      else await ctx.tx.insert('payroll', run)
      ctx.log('HR', 'Payroll prepared', `${month} · ${plural(lines.length, 'employee')} · net ${naira(lines.reduce((s, l) => s + l.net, 0))}`)
    },
  }),

  'payroll.approve': def({
    screens: ['hr'],
    roles: ['manager'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const run = await mustGet<PayrollRun>(ctx, 'payroll', id, 'Payroll')
      await ctx.tx.set('payroll', id, { status: 'approved' })
      const net = run.lines.reduce((s, l) => s + l.net, 0)
      await ctx.tx.insert('expenses', { id: newId('ex_'), date: ctx.today, category: 'Salaries & wages', description: `Payroll ${run.month}`, amount: net, method: 'Bank transfer', by: ctx.user.id, ref: run.id })
      ctx.log('HR', 'Payroll approved', `${run.month} · ${naira(net)} net · posted to expenses`)
    },
  }),
}
