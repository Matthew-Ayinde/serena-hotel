import 'server-only'
import { randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { fmtDate, nowISO } from '../../dates'
import { initialsOf, naira, plural } from '../../format'
import { phoneKey } from '../../guests'
import { ROLE_LABEL, SCREEN_LABELS, type Screen } from '../../permissions'
import { roundTo500, ruleKey } from '../../rates'
import type { DayRule, Guest, Promo, RatePlanDef, Reservation, Role, Room, RoomType, Season, Settings, StaffUser } from '../../types'
import { ROLES } from '../../types'
import { hashPassword, revokeSessions } from '../auth'
import { newId } from '../db'
import { env } from '../env'
import { emails, sendMail } from '../mailer'
import { def, fail, isManager, mustGet, type Ctx, isoDate } from './context'

const gname = (g: Guest) => `${g.firstName} ${g.lastName}`

async function setSettings(ctx: Ctx, patch: Partial<Settings>) {
  await ctx.tx.db.collection('settings').updateOne({ _id: 'main' as never }, { $set: { ...patch, _u: new Date() } }, ctx.tx.session ? { session: ctx.tx.session } : {})
  ctx.tx.touched.add('settings')
  Object.assign(ctx.settings, patch)
}

const guestPatch = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().max(120).optional(),
  nationality: z.string().trim().max(40).optional(),
  company: z.string().trim().max(80).nullable().optional(),
  preferences: z.array(z.string().max(80)).max(30).optional(),
  notes: z.string().max(2000).optional(),
  marketing: z.boolean().optional(),
  idType: z.string().max(40).optional(),
  idNumber: z.string().max(40).optional(),
})

export const adminCommands = {
  /* ── Guests ── */
  'guest.create': def({
    screens: ['guests', 'front-desk', 'reservations'],
    schema: guestPatch.required({ firstName: true, lastName: true, phone: true }),
    async run(ctx, p) {
      const g: Guest = { id: newId('g_'), firstName: p.firstName, lastName: p.lastName, phone: p.phone, email: (p.email ?? '').toLowerCase(), nationality: p.nationality || 'Nigerian', company: p.company || undefined, stays: 0, preferences: p.preferences ?? [], marketing: !!p.marketing, loyaltyPoints: 0, createdAt: nowISO() }
      await ctx.tx.insert('guests', { ...g, phoneKey: phoneKey(g.phone) })
      ctx.log('Guests', 'Profile created', gname(g))
      return { guest: g }
    },
  }),

  'guest.update': def({
    screens: ['guests', 'front-desk'],
    schema: z.object({ id: z.string(), patch: guestPatch }),
    async run(ctx, { id, patch }) {
      const g = await mustGet<Guest>(ctx, 'guests', id, 'Guest')
      if (g.anonymised) fail('This profile was erased.')
      const set: Record<string, unknown> = {}
      const unset: string[] = []
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue
        if (v === null || v === '') {
          if (k === 'company') unset.push(k)
          else set[k] = v ?? ''
        } else set[k] = k === 'email' ? String(v).toLowerCase() : v
      }
      if (set.phone) set.phoneKey = phoneKey(String(set.phone))
      await ctx.tx.set('guests', id, set, unset)
      ctx.log('Guests', 'Profile updated', `${gname({ ...g, ...set } as Guest)} · ${[...Object.keys(set).filter((k) => k !== 'phoneKey'), ...unset].join(', ')}`)
    },
  }),

  'guest.vip': def({
    screens: ['guests', 'front-desk'],
    schema: z.object({ id: z.string(), vip: z.boolean() }),
    async run(ctx, { id, vip }) {
      const g = await mustGet<Guest>(ctx, 'guests', id, 'Guest')
      await ctx.tx.set('guests', id, { vip })
      ctx.log('Guests', vip ? 'Marked VIP' : 'VIP removed', gname(g))
    },
  }),

  'guest.blacklist': def({
    screens: ['guests'],
    roles: ['manager'],
    schema: z.object({ id: z.string(), reason: z.string().min(10).max(300).nullable() }),
    async run(ctx, { id, reason }) {
      const g = await mustGet<Guest>(ctx, 'guests', id, 'Guest')
      if (reason) await ctx.tx.set('guests', id, { blacklist: { reason, at: nowISO(), by: ctx.user.id } })
      else await ctx.tx.set('guests', id, {}, ['blacklist'])
      ctx.log('Guests', reason ? 'Guest blacklisted' : 'Blacklist removed', reason ? `${gname(g)} · ${reason}` : gname(g))
    },
  }),

  'guest.merge': def({
    screens: ['guests'],
    schema: z.object({ keepId: z.string(), dropId: z.string() }),
    async run(ctx, { keepId, dropId }) {
      if (keepId === dropId) fail('Choose two different profiles.')
      const keep = await mustGet<Guest>(ctx, 'guests', keepId, 'Guest')
      const drop = await mustGet<Guest>(ctx, 'guests', dropId, 'Guest')
      const moved = await ctx.tx.update('reservations', { guestId: dropId }, { $set: { guestId: keepId } }, true)
      await ctx.tx.set('guests', keepId, {
        stays: keep.stays + drop.stays,
        preferences: [...new Set([...keep.preferences, ...drop.preferences])],
        vip: !!(keep.vip || drop.vip),
        company: keep.company ?? drop.company,
        idType: keep.idType ?? drop.idType,
        idNumber: keep.idNumber ?? drop.idNumber,
        loyaltyPoints: (keep.loyaltyPoints ?? 0) + (drop.loyaltyPoints ?? 0),
        marketing: !!(keep.marketing || drop.marketing),
        notes: [keep.notes, drop.notes, `Merged with duplicate profile (${drop.email || drop.phone}).`].filter(Boolean).join('\n'),
      })
      await ctx.tx.remove('guests', dropId)
      ctx.log('Guests', 'Profiles merged', `${gname(drop)} (${drop.email || drop.phone}) merged into ${gname(keep)} · ${plural(moved, 'booking')} moved`)
      return { moved }
    },
  }),

  'guest.erase': def({
    screens: ['guests'],
    roles: ['manager'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const g = await mustGet<Guest>(ctx, 'guests', id, 'Guest')
      const active = await ctx.tx.count('reservations', { guestId: id, status: { $in: ['confirmed', 'checked_in'] } })
      if (active) fail('This guest has an upcoming or current stay. Erase their data after they check out.')
      await ctx.tx.set('guests', id, { firstName: 'Deleted', lastName: `guest ${id.toUpperCase()}`, phone: '—', email: '—', preferences: [], marketing: false, vip: false, anonymised: true, phoneKey: '' }, ['idType', 'idNumber', 'notes', 'company'])
      await ctx.tx.update('reservations', { guestId: id }, { $unset: { signature: '', idFile: '', preCheckIn: '' } }, true)
      ctx.log('Guests', 'Personal data erased', `${gname(g)}: contact details, ID and preferences removed on request (NDPA). Financial records kept for tax.`)
    },
  }),

  'guest.redeemPoints': def({
    screens: ['guests', 'front-desk', 'folio'],
    schema: z.object({ id: z.string(), resId: z.string(), points: z.number().int().positive() }),
    async run(ctx, { id, resId, points }) {
      const g = await mustGet<Guest>(ctx, 'guests', id, 'Guest')
      if ((g.loyaltyPoints ?? 0) < points) fail('Not enough points.')
      const res = await mustGet<Reservation>(ctx, 'reservations', resId, 'Reservation')
      if (res.guestId !== id || (res.status !== 'checked_in' && res.status !== 'confirmed')) fail('Points can only be used on this guest’s open stay.')
      const value = points * ctx.settings.loyalty.nairaPerPoint
      await ctx.tx.set('guests', id, { loyaltyPoints: (g.loyaltyPoints ?? 0) - points })
      await ctx.tx.insert('charges', { id: newId('c_'), resId, date: ctx.today, time: nowISO(), dept: 'Discount', desc: `Loyalty points redeemed (${points})`, amount: -value, by: ctx.user.id })
      ctx.log('Guests', 'Points redeemed', `${gname(g)} · ${points} points = ${naira(value)} off`, res.code)
    },
  }),

  /* ── Rates & rooms ── */
  'rates.baseRate': def({
    screens: ['rates'],
    schema: z.object({ typeId: z.string(), rate: z.number().int().min(1000).max(10_000_000) }),
    async run(ctx, { typeId, rate }) {
      const t = await mustGet<RoomType>(ctx, 'roomTypes', typeId, 'Room type')
      await ctx.tx.set('roomTypes', typeId, { rate })
      ctx.log('Rates', 'Base rate changed', `${t.name}: ${naira(t.rate)} → ${naira(rate)}`)
    },
  }),

  'roomType.update': def({
    screens: ['rates'],
    schema: z.object({
      id: z.string(),
      name: z.string().min(2).max(60),
      capacity: z.number().int().min(1).max(10),
      bed: z.string().max(60),
      size: z.number().int().min(5).max(500),
      view: z.string().max(60),
      description: z.string().max(600),
      amenities: z.array(z.string().max(60)).max(20),
      image: z.string().max(500),
    }),
    async run(ctx, { id, ...p }) {
      await mustGet<RoomType>(ctx, 'roomTypes', id, 'Room type')
      await ctx.tx.set('roomTypes', id, p)
      ctx.log('Rates', 'Room type updated', p.name)
    },
  }),

  'roomType.create': def({
    screens: ['rates'],
    roles: ['manager'],
    schema: z.object({ id: z.string().regex(/^[A-Z]{2,4}$/), name: z.string().min(2), rate: z.number().int().positive(), capacity: z.number().int().min(1), bed: z.string(), size: z.number().int(), view: z.string(), description: z.string() }),
    async run(ctx, p) {
      if (await ctx.tx.get('roomTypes', p.id)) fail(`Code ${p.id} is already used.`)
      const sort = (await ctx.tx.count('roomTypes')) + 1
      await ctx.tx.insert('roomTypes', { ...p, amenities: [], image: '/images/rooms/deluxe.jpg', sort } satisfies RoomType)
      ctx.log('Rates', 'Room type created', `${p.name} (${p.id}) · ${naira(p.rate)}`)
    },
  }),

  'room.save': def({
    screens: ['rates'],
    schema: z.object({ id: z.string().optional(), number: z.string().regex(/^[0-9A-Za-z-]{1,8}$/), typeId: z.string(), floor: z.number().int().min(0).max(80), notes: z.string().max(200).optional(), active: z.boolean() }),
    async run(ctx, p) {
      await mustGet<RoomType>(ctx, 'roomTypes', p.typeId, 'Room type')
      const dup = await ctx.tx.find<Room>('rooms', { number: p.number, ...(p.id ? { _id: { $ne: p.id as never } } : {}) }, { limit: 1 })
      if (dup.length) fail(`Room ${p.number} already exists.`)
      if (p.id) {
        const room = await mustGet<Room>(ctx, 'rooms', p.id, 'Room')
        if (room.typeId !== p.typeId || !p.active) {
          const future = await ctx.tx.count('reservations', { roomId: p.id, status: { $in: ['confirmed', 'checked_in'] } })
          if (future) fail(`Room ${room.number} has ${plural(future, 'booking')}. Move them before changing its type or taking it out of service.`)
        }
        await ctx.tx.set('rooms', p.id, { number: p.number, typeId: p.typeId, floor: p.floor, notes: p.notes, active: p.active })
        ctx.log('Rates', 'Room updated', `Room ${p.number}`)
      } else {
        await ctx.tx.insert('rooms', { id: `r${p.number}`, number: p.number, typeId: p.typeId, floor: p.floor, hk: 'clean', notes: p.notes, active: p.active } satisfies Room)
        ctx.log('Rates', 'Room added', `Room ${p.number} · ${p.typeId}`)
      }
    },
  }),

  'rates.dayRules': def({
    screens: ['rates'],
    schema: z.object({
      typeIds: z.array(z.string()).min(1),
      dates: z.array(z.string()).min(1).max(400),
      rule: z.object({ price: z.number().int().positive().nullable().optional(), adjustPct: z.number().min(-90).max(300).optional(), stopSell: z.boolean().optional(), minStay: z.number().int().min(1).max(30).optional() }),
    }),
    async run(ctx, { typeIds, dates, rule }) {
      const types = await ctx.tx.find<RoomType>('roomTypes', { _id: { $in: typeIds as never[] } })
      const existing = await ctx.tx.find<DayRule & { id: string }>('dayRules', { _id: { $in: typeIds.flatMap((t) => dates.map((d) => ruleKey(t, d))) as never[] } })
      const byKey = new Map(existing.map((e) => [e.id, e]))
      for (const t of types) {
        for (const date of dates) {
          const key = ruleKey(t.id, date)
          const prev = byKey.get(key)
          const next: DayRule = { price: prev?.price, stopSell: prev?.stopSell, minStay: prev?.minStay }
          if (rule.price === null) delete next.price
          else if (typeof rule.price === 'number') next.price = rule.price
          if (rule.adjustPct !== undefined) next.price = roundTo500((prev?.price ?? t.rate) * (1 + rule.adjustPct / 100))
          if (rule.stopSell !== undefined) next.stopSell = rule.stopSell || undefined
          if (rule.minStay !== undefined) next.minStay = rule.minStay > 1 ? rule.minStay : undefined
          const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined))
          if (!Object.keys(clean).length) {
            if (prev) await ctx.tx.remove('dayRules', key)
          } else if (prev) {
            await ctx.tx.db.collection('dayRules').replaceOne({ _id: key as never }, { typeId: t.id, date, ...clean, _u: new Date() }, ctx.tx.session ? { session: ctx.tx.session } : {})
            ctx.tx.touched.add('dayRules')
          } else await ctx.tx.insert('dayRules', { id: key, typeId: t.id, date, ...clean })
        }
      }
      const sorted = [...dates].sort()
      const span = sorted.length === 1 ? sorted[0] : `${sorted[0]} – ${sorted.at(-1)}`
      const parts: string[] = []
      if (rule.price === null) parts.push('price reset to standard')
      else if (typeof rule.price === 'number') parts.push(`price ${naira(rule.price)}`)
      if (rule.adjustPct !== undefined) parts.push(`price ${rule.adjustPct >= 0 ? '+' : ''}${rule.adjustPct}%`)
      if (rule.stopSell !== undefined) parts.push(rule.stopSell ? 'closed to new bookings' : 'reopened for sale')
      if (rule.minStay !== undefined) parts.push(`minimum stay ${rule.minStay}`)
      ctx.log('Rates', 'Rates updated', `${typeIds.join(', ')} · ${span} · ${parts.join(', ') || 'no change'}`)
    },
  }),

  'rates.weekend': def({
    screens: ['rates'],
    schema: z.object({ value: z.number().min(0).max(2) }),
    async run(ctx, { value }) {
      await setSettings(ctx, { weekendUplift: value })
      ctx.log('Rates', 'Weekend pricing', `Friday and Saturday uplift set to ${Math.round(value * 100)}%`)
    },
  }),

  'rates.seasonAdd': def({
    screens: ['rates'],
    schema: z.object({ name: z.string().min(2).max(60), start: isoDate, end: isoDate, adjust: z.number().min(-0.9).max(3) }),
    async run(ctx, s) {
      if (s.end < s.start) fail('The season must end after it starts.')
      const season: Season = { id: newId('se_'), ...s }
      await ctx.tx.insert('seasons', season)
      ctx.log('Rates', 'Season added', `${s.name} · ${s.start} – ${s.end} · ${s.adjust >= 0 ? '+' : ''}${Math.round(s.adjust * 100)}%`)
    },
  }),

  'rates.seasonRemove': def({
    screens: ['rates'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const s = await mustGet<Season>(ctx, 'seasons', id, 'Season')
      await ctx.tx.remove('seasons', id)
      ctx.log('Rates', 'Season removed', s.name)
    },
  }),

  'rates.promoAdd': def({
    screens: ['rates'],
    schema: z.object({ code: z.string(), percent: z.number().int().min(1).max(50), validUntil: isoDate, note: z.string().max(80).optional() }),
    async run(ctx, p) {
      const code = p.code.trim().toUpperCase()
      if (!/^[A-Z0-9]{4,16}$/.test(code)) fail('Use 4–16 letters or numbers, no spaces.')
      if (await ctx.tx.get('promos', code)) fail(`${code} already exists.`)
      const promo: Promo = { code, percent: p.percent, validUntil: p.validUntil, uses: 0, active: true, note: p.note }
      await ctx.tx.insert('promos', { id: code, ...promo })
      ctx.log('Rates', 'Promo code created', `${code} · ${p.percent}% off room rate · valid until ${fmtDate(p.validUntil, 'd MMM yyyy')}`)
    },
  }),

  'rates.promoToggle': def({
    screens: ['rates'],
    schema: z.object({ code: z.string() }),
    async run(ctx, { code }) {
      const p = await mustGet<Promo>(ctx, 'promos', code, 'Promo')
      await ctx.tx.set('promos', code, { active: !p.active })
      ctx.log('Rates', p.active ? 'Promo paused' : 'Promo activated', code)
    },
  }),

  'rates.plans': def({
    screens: ['rates'],
    roles: ['manager'],
    schema: z.object({ plans: z.array(z.object({ id: z.string().regex(/^[A-Z0-9]{2,6}$/), name: z.string().min(2).max(40), kind: z.enum(['fixed', 'percent']), value: z.number(), description: z.string().max(160), minNights: z.number().int().min(1).max(60).optional(), online: z.boolean() })).min(1).max(10) }),
    async run(ctx, { plans }) {
      await setSettings(ctx, { ratePlans: plans as RatePlanDef[] })
      ctx.log('Rates', 'Rate plans updated', plans.map((p) => p.name).join(', '))
    },
  }),

  /* ── Settings ── */
  'settings.hotel': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({ patch: z.record(z.string(), z.unknown()) }),
    async run(ctx, { patch }) {
      const allowedKeys = ['name', 'shortName', 'tagline', 'address', 'city', 'phone', 'whatsapp', 'email', 'website', 'tin', 'rcNumber', 'checkInTime', 'checkOutTime', 'mapQuery', 'bank', 'social']
      const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowedKeys.includes(k)))
      if ('name' in clean && !String(clean.name).trim()) fail('The hotel name cannot be empty.')
      await setSettings(ctx, { hotel: { ...ctx.settings.hotel, ...clean } as Settings['hotel'] })
      ctx.log('Settings', 'Property settings saved', Object.keys(clean).join(', '))
    },
  }),

  'settings.gallery': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({
      images: z.array(z.object({
        id: z.string().min(1).max(40),
        url: z.string().trim().min(1).max(500).refine((u) => u.startsWith('/') || u.startsWith('https://'), 'Image URL must be https:// or a site path.'),
        alt: z.string().trim().max(160),
        caption: z.string().trim().max(80).optional(),
      })).max(24),
    }),
    async run(ctx, { images }) {
      if (new Set(images.map((i) => i.id)).size !== images.length) fail('Each gallery photo needs a unique id.')
      await setSettings(ctx, { gallery: images.map((i) => ({ ...i, alt: i.alt || i.caption || 'Photo of Serena Hotel and Suites', caption: i.caption || undefined })) })
      ctx.log('Settings', 'Website gallery updated', `${images.length} photo${images.length === 1 ? '' : 's'}`)
    },
  }),

  'settings.testimonials': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({
      items: z.array(z.object({
        id: z.string().min(1).max(40),
        name: z.string().trim().min(1, 'Every review needs a name.').max(80),
        quote: z.string().trim().min(1, 'Every review needs the guest’s words.').max(600),
        source: z.string().trim().max(60).optional(),
        photo: z.string().trim().max(500).refine((u) => !u || u.startsWith('/') || u.startsWith('https://'), 'Photo URL must be https:// or a site path.').optional(),
        rating: z.number().int().min(1).max(5).optional(),
      })).max(24),
    }),
    async run(ctx, { items }) {
      if (new Set(items.map((i) => i.id)).size !== items.length) fail('Each review needs a unique id.')
      await setSettings(ctx, { testimonials: items.map((i) => ({ ...i, source: i.source || undefined, photo: i.photo || undefined })) })
      ctx.log('Settings', 'Guest reviews updated', `${items.length} review${items.length === 1 ? '' : 's'}`)
    },
  }),

  'settings.policies': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({
      serviceRate: z.number().min(0).max(0.3).optional(),
      vatRate: z.number().min(0).max(0.3).optional(),
      levyRate: z.number().min(0).max(0.2).optional(),
      cancellation: z.object({ freeHours: z.number().int().min(0).max(720), feeNights: z.number().int().min(0).max(5) }).optional(),
      fees: z.object({ lateCheckout: z.number().int().min(0), earlyCheckin: z.number().int().min(0) }).optional(),
      loyalty: z.object({ pointsPerThousand: z.number().min(0).max(100), nairaPerPoint: z.number().min(0).max(10000) }).optional(),
      pos: z.object({ happyHour: z.object({ enabled: z.boolean(), start: z.string(), end: z.string(), percent: z.number().int().min(0).max(80) }) }).optional(),
      notifyEmail: z.string().max(120).optional(),
      dailyReportEmail: z.boolean().optional(),
    }),
    async run(ctx, patch) {
      await setSettings(ctx, patch as Partial<Settings>)
      const parts = Object.keys(patch).map((k) => (k === 'serviceRate' || k === 'vatRate' || k === 'levyRate' ? `${k} ${((patch as Record<string, number>)[k]! * 100).toFixed(1)}%` : k))
      ctx.log('Settings', 'Policies changed', parts.join(', '))
    },
  }),

  'settings.permission': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({ screen: z.string(), role: z.enum(ROLES as [Role, ...Role[]]), allowed: z.boolean() }),
    async run(ctx, { screen, role, allowed }) {
      if (!(screen in SCREEN_LABELS)) fail('Unknown screen.')
      if (role === 'manager') fail('Managers always have full access.')
      const current = new Set(ctx.settings.permissions[screen] ?? [])
      if (allowed) current.add(role)
      else current.delete(role)
      await setSettings(ctx, { permissions: { ...ctx.settings.permissions, [screen]: [...current] } })
      ctx.log('Settings', allowed ? 'Access granted' : 'Access removed', `${ROLE_LABEL[role]} · ${SCREEN_LABELS[screen as Screen]}`)
    },
  }),

  'settings.approvals': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({ voidNeedsApproval: z.boolean().optional(), discountNeedsApproval: z.boolean().optional(), refundNeedsApproval: z.boolean().optional() }),
    async run(ctx, patch) {
      await setSettings(ctx, { approvals: { ...ctx.settings.approvals, ...patch } })
      ctx.log('Settings', 'Approval rule changed', Object.entries(patch).map(([k, v]) => `${k.replace('NeedsApproval', '')}: ${v ? 'manager PIN required' : 'no approval'}`).join(', '))
    },
  }),

  'settings.security': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({ sessionHours: z.number().int().min(1).max(24), idleMinutes: z.number().int().min(5).max(240), twoFactorRoles: z.array(z.enum(ROLES as [Role, ...Role[]])) }),
    async run(ctx, p) {
      await setSettings(ctx, { security: p })
      ctx.log('Security', 'Sign-in policy changed', `Sessions ${p.sessionHours} h · idle sign-out ${p.idleMinutes} min · email codes for ${p.twoFactorRoles.map((r) => ROLE_LABEL[r]).join(', ') || 'nobody'}`)
    },
  }),

  /* ── Staff accounts ── */
  'staff.save': def({
    screens: ['settings', 'hr'],
    roles: ['manager'],
    schema: z.object({
      id: z.string().optional(),
      name: z.string().min(2).max(80),
      email: z.string().email().max(120),
      title: z.string().min(2).max(60),
      role: z.enum(ROLES as [Role, ...Role[]]),
      phone: z.string().max(30).optional(),
      department: z.string().max(60).optional(),
      startDate: isoDate.optional(),
      salary: z.number().int().min(0).optional(),
      bankAccount: z.string().max(60).optional(),
      emergencyContact: z.string().max(120).optional(),
      active: z.boolean().default(true),
    }),
    async run(ctx, p) {
      const email = p.email.toLowerCase()
      const dup = await ctx.tx.find('staff', { email, ...(p.id ? { _id: { $ne: p.id as never } } : {}) }, { limit: 1 })
      if (dup.length) fail('Another account uses that email.')
      if (p.id) {
        const s = await mustGet<StaffUser>(ctx, 'staff', p.id, 'Staff member')
        if (p.id === ctx.user.id && (!p.active || p.role !== 'manager')) fail('You cannot remove your own manager access.')
        await ctx.tx.set('staff', p.id, { ...p, email, initials: initialsOf(p.name) })
        if (!p.active) await revokeSessions(p.id)
        ctx.log('Security', p.active ? 'Staff account updated' : 'Staff account deactivated', `${p.name} · ${ROLE_LABEL[p.role]}${s.role !== p.role ? ` (was ${ROLE_LABEL[s.role]})` : ''}`)
        return {}
      }
      const temp = `Serena-${randomInt(100000, 999999)}`
      const user = { id: newId('u_'), name: p.name, email, title: p.title, role: p.role, initials: initialsOf(p.name), active: true, phone: p.phone, department: p.department, startDate: p.startDate, salary: p.salary, bankAccount: p.bankAccount, emergencyContact: p.emergencyContact, mustChangePassword: true, passwordHash: await hashPassword(temp) }
      await ctx.tx.insert('staff', user)
      ctx.log('Security', 'Staff account created', `${p.name} · ${ROLE_LABEL[p.role]} · ${email}`)
      const mail = emails.staffWelcome(ctx.settings.hotel, p.name, email, temp, `${env.siteUrl}/staff/login`)
      ctx.after(() => sendMail({ to: email, ...mail }))
      return { tempPassword: temp }
    },
  }),

  'staff.resetPassword': def({
    screens: ['settings', 'hr'],
    roles: ['manager'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const s = await mustGet<StaffUser>(ctx, 'staff', id, 'Staff member')
      const temp = `Serena-${randomInt(100000, 999999)}`
      await ctx.tx.set('staff', id, { passwordHash: await hashPassword(temp), mustChangePassword: true })
      await revokeSessions(id)
      ctx.log('Security', 'Password reset', `${s.name} must choose a new password at next sign-in`)
      const mail = emails.staffWelcome(ctx.settings.hotel, s.name, s.email, temp, `${env.siteUrl}/staff/login`)
      ctx.after(() => sendMail({ to: s.email, ...mail }))
      return { tempPassword: temp }
    },
  }),

  'staff.generatePin': def({
    screens: ['settings'],
    roles: ['manager'],
    schema: z.object({ id: z.string() }),
    async run(ctx, { id }) {
      const s = await mustGet<StaffUser>(ctx, 'staff', id, 'Staff member')
      if (s.role !== 'manager') fail('Approval PINs are for managers only.')
      const pin = String(randomInt(0, 10000)).padStart(4, '0')
      await ctx.tx.set('staff', id, { pinHash: await bcrypt.hash(pin, 10) })
      ctx.log('Security', 'Approval PIN generated', s.name)
      return { pin }
    },
  }),

  'me.setPin': def({
    roles: ['manager'],
    schema: z.object({ pin: z.string().regex(/^\d{4,6}$/) }),
    async run(ctx, { pin }) {
      if (!isManager(ctx)) fail('Only managers have approval PINs.')
      const others = await ctx.tx.db.collection('staff').find({ role: 'manager', _id: { $ne: ctx.user.id as never }, pinHash: { $exists: true } }).toArray()
      for (const o of others) if (await bcrypt.compare(pin, o.pinHash as string)) fail('Another manager already uses that PIN. Choose a different one.')
      await ctx.tx.set('staff', ctx.user.id, { pinHash: await bcrypt.hash(pin, 10) })
      ctx.log('Security', 'Approval PIN changed', ctx.user.name)
    },
  }),
}
