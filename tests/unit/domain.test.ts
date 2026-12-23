import { describe, expect, it } from 'vitest'
import { findConflict, freeRooms, overlaps, typeAvailability } from '@/lib/availability'
import { nightsBetween, shift } from '@/lib/dates'
import { naira, nairaCompact } from '@/lib/format'
import { findDuplicates } from '@/lib/guests'
import { canAccess, homeFor } from '@/lib/permissions'
import { folioTotals, withTaxes } from '@/lib/pricing'
import { planPrice, priceFor, quoteStay, type RateBook } from '@/lib/rates'
import { roomState } from '@/lib/rooms'
import type { Charge, Guest, Payment, Reservation, Room } from '@/lib/types'
import { DEFAULT_RATE_PLANS } from '@/lib/defaults'

const res = (p: Partial<Reservation>): Reservation => ({ id: 'r', code: 'SH-1', guestId: 'g', typeId: 'CLS', roomId: 'r101', checkIn: '2026-12-10', checkOut: '2026-12-12', adults: 1, children: 0, status: 'confirmed', source: 'Phone', ratePlan: 'RO', rate: 45000, createdAt: '', createdBy: 'u', postedNights: [], ...p })
const room = (p: Partial<Room>): Room => ({ id: 'r101', number: '101', typeId: 'CLS', floor: 1, hk: 'clean', active: true, ...p })

describe('taxes and folios', () => {
  it('applies service charge, then VAT on net + service', () => {
    expect(withTaxes(100000)).toEqual({ net: 100000, service: 10000, levy: 0, vat: 8250, total: 118250 })
  })
  it('supports a levy and custom rates', () => {
    expect(withTaxes(100000, { serviceRate: 0.1, vatRate: 0.075, levyRate: 0.05 }).total).toBe(123250)
  })
  it('excludes voided charges and nets refunds', () => {
    const charges = [{ amount: 50000 }, { amount: 20000, void: { reason: 'x', by: 'u', approvedBy: 'u', at: '' } }] as Charge[]
    const payments = [{ amount: 60000 }, { amount: -1000 }] as Payment[]
    const t = folioTotals(charges, payments)
    expect(t.net).toBe(50000)
    expect(t.paid).toBe(59000)
    expect(t.balance).toBe(withTaxes(50000).total - 59000)
  })
})

describe('availability', () => {
  it('treats check-out day as free for a new arrival', () => {
    expect(overlaps('2026-12-10', '2026-12-12', '2026-12-12', '2026-12-14')).toBe(false)
    expect(overlaps('2026-12-10', '2026-12-13', '2026-12-12', '2026-12-14')).toBe(true)
  })
  it('finds a clash only for bookings that hold the room', () => {
    const list = [res({ id: 'a' }), res({ id: 'b', status: 'cancelled' })]
    expect(findConflict(list, 'r101', '2026-12-11', '2026-12-13')?.id).toBe('a')
    expect(findConflict(list, 'r101', '2026-12-11', '2026-12-13', 'a')).toBeUndefined()
  })
  it('skips out-of-order rooms and counts unassigned bookings against the type', () => {
    const rooms = [room({}), room({ id: 'r102', number: '102', hk: 'ooo' }), room({ id: 'r103', number: '103' })]
    expect(freeRooms(rooms, [res({})], '2026-12-10', '2026-12-11').map((r) => r.id)).toEqual(['r103'])
    expect(typeAvailability(rooms, [res({}), res({ id: 'u', roomId: null })], 'CLS', '2026-12-10', '2026-12-11')).toBe(0)
  })
})

describe('rates', () => {
  const book: RateBook = { baseRates: { CLS: 45000 }, weekendUplift: 0.1, seasons: [{ id: 's', name: 'Peak', start: '2026-12-18', end: '2027-01-03', adjust: 0.35 }], dayRules: { 'CLS|2026-12-08': { price: 60000, minStay: 2 }, 'CLS|2026-12-09': { stopSell: true } }, plans: DEFAULT_RATE_PLANS }
  it('adds weekend uplift on Friday and Saturday nights, rounded to ₦500', () => {
    expect(priceFor(book, 'CLS', '2026-12-04').price).toBe(49500) // Friday
    expect(priceFor(book, 'CLS', '2026-12-07').price).toBe(45000) // Monday
  })
  it('stacks seasons and honours day overrides', () => {
    expect(priceFor(book, 'CLS', '2026-12-21').price).toBe(61000)
    expect(priceFor(book, 'CLS', '2026-12-08')).toMatchObject({ price: 60000, override: true })
  })
  it('applies plans, promos and restrictions to a stay', () => {
    expect(planPrice(DEFAULT_RATE_PLANS, 'LONG', 45000)).toBe(36000)
    expect(planPrice(DEFAULT_RATE_PLANS, 'CORP', 45000)).toBe(38250)
    const q = quoteStay(book, 'CLS', '2026-12-08', '2026-12-10', 'RO', { code: 'X', percent: 10, validUntil: '2027-01-01', uses: 0, active: true })
    expect(q.gross).toBe(105000)
    expect(q.discount).toBe(10500)
    expect(q.closed).toEqual(['2026-12-09'])
    expect(quoteStay(book, 'CLS', '2026-12-08', '2026-12-09', 'RO').minStayViolated).toBe(true)
  })
})

describe('rooms, guests, permissions, formatting', () => {
  it('derives room state from housekeeping and occupancy', () => {
    expect(roomState(room({ hk: 'dirty' }), res({ status: 'checked_in' }))).toBe('occupied_dirty')
    expect(roomState(room({ hk: 'ooo' }), undefined)).toBe('ooo')
    expect(roomState(room({ hk: 'inspected' }), undefined)).toBe('inspected')
  })
  it('flags duplicates by phone (local or international format) or exact name', () => {
    const g = (id: string, firstName: string, lastName: string, phone: string) => ({ id, firstName, lastName, phone, email: '', stays: 0, preferences: [] }) as Guest
    const d = findDuplicates([g('a', 'Chiamaka', 'Nwosu', '+234 809 774 1203'), g('b', 'C.', 'Nwosu', '0809 774 1203'), g('c', 'Ada', 'Obi', '+234 1')])
    expect(d.get('a')).toEqual(['b'])
    expect(d.has('c')).toBe(false)
  })
  it('uses screen permissions outside reserved housekeeping access', () => {
    expect(canAccess({}, 'manager', '/staff/settings')).toBe(true)
    expect(canAccess(undefined, 'housekeeping', '/staff/reports')).toBe(false)
    expect(canAccess({ reports: ['frontdesk'] }, 'frontdesk', '/staff/reports')).toBe(true)
    expect(canAccess(undefined, 'restaurant', '/staff/account')).toBe(true)
    expect(homeFor(undefined, 'housekeeping')).toBe('/staff/account')
  })
  it('reserves housekeeping even with pre-existing screen grants', () => {
    const grants = { housekeeping: ['frontdesk', 'housekeeping'] as import('../../lib/types').Role[] }
    expect(canAccess(grants, 'manager', '/staff/housekeeping?view=rooms')).toBe(true)
    for (const role of grants.housekeeping) expect(canAccess(grants, role, '/staff/housekeeping')).toBe(false)
    expect(canAccess({ maintenance: ['housekeeping'] }, 'housekeeping', '/staff/maintenance')).toBe(false)
    expect(homeFor(grants, 'housekeeping_supervisor')).toBe('/staff/housekeeping')
  })
  it('formats naira with a true minus sign', () => {
    expect(naira(-1500)).toBe('−₦1,500')
    expect(nairaCompact(1_234_567)).toBe('₦1.23M')
    expect(nightsBetween('2026-12-30', shift('2026-12-30', 3))).toBe(3)
  })
})

describe('date display helpers never throw', () => {
  it('shows a dash for missing or malformed dates', async () => {
    const { fmtDate, fmtTime, fmtDateTime } = await import('@/lib/dates')
    for (const bad of ['', undefined, null, 'not-a-date', '2026-13-45']) {
      expect(fmtDate(bad as string)).toBe('—')
      expect(fmtTime(bad as string)).toBe('—')
      expect(fmtDateTime(bad as string)).toBe('—')
    }
    expect(fmtDate('2026-12-10', 'd MMM yyyy')).toBe('10 Dec 2026')
  })
})
