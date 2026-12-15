import { describe, expect, it } from 'vitest'
import { ROOM_COUNTS, ROOM_TYPES_DEFAULT, TOTAL_ROOMS, DEFAULT_HOTEL, DEFAULT_RATE_PLANS } from '@/lib/defaults'
import { clock, hotelPolicies, stayTerms } from '@/lib/policies'

const at = (iso: string) => new Date(iso).getTime()
const res = (p: { checkIn: string; createdAt: string; hold?: { until: string; deposit: number } }) => p

describe('hotel setup', () => {
  it('has 32 rooms in five categories at the confirmed rates, two guests each', () => {
    expect(TOTAL_ROOMS).toBe(32)
    expect(ROOM_COUNTS).toEqual({ CLS: 11, DLX: 10, SDX: 7, EDX: 2, EXS: 2 })
    expect(Object.fromEntries(ROOM_TYPES_DEFAULT.map((t) => [t.id, t.rate]))).toEqual({ CLS: 35000, DLX: 38000, SDX: 40000, EDX: 45000, EXS: 65000 })
    expect(ROOM_TYPES_DEFAULT.every((t) => t.capacity === 2)).toBe(true)
  })
  it('gives only the executive rooms the extra amenities', () => {
    const extra = (id: string) => ROOM_TYPES_DEFAULT.find((t) => t.id === id)!.amenities.includes('Electric kettle')
    expect(['CLS', 'DLX', 'SDX'].map(extra)).toEqual([false, false, false])
    expect(['EDX', 'EXS'].map(extra)).toEqual([true, true])
    const suite = ROOM_TYPES_DEFAULT.find((t) => t.id === 'EXS')!
    expect(suite.amenities).toEqual(expect.arrayContaining(['Jacuzzi', 'Separate bedroom and living room']))
    expect(ROOM_TYPES_DEFAULT.every((t) => t.description.length > 100)).toBe(true)
  })
  it('checks in at 1 PM and out at noon, with no paid breakfast plan online', () => {
    expect([clock(DEFAULT_HOTEL.checkInTime), clock(DEFAULT_HOTEL.checkOutTime)]).toEqual(['1:00 PM', '12:00 PM'])
    expect(DEFAULT_RATE_PLANS.filter((p) => p.online).map((p) => p.id)).toEqual(['RO'])
  })
  it('publishes every policy section', () => {
    expect(hotelPolicies(DEFAULT_HOTEL).map((s) => s.id)).toEqual(['reservations', 'payment', 'cancellation', 'checkin', 'visitors'])
  })
})

describe('stayTerms', () => {
  // Arrival 20 Dec at 13:00 WAT = 12:00 UTC.
  const paid = res({ checkIn: '2026-12-20', createdAt: '2026-12-10T09:00:00Z' })
  it('lets a paid booking move before check-in time, including within 24 hours', () => {
    expect(stayTerms(paid, '13:00', at('2026-12-15T10:00:00Z'))).toEqual({ stage: 'open', canMove: true })
    expect(stayTerms(paid, '13:00', at('2026-12-20T11:59:00Z')).canMove).toBe(true)
  })
  it('treats anything after check-in time as a no-show that cannot move', () => {
    const t = stayTerms(paid, '13:00', at('2026-12-20T12:00:00Z'))
    expect(t.stage).toBe('closed')
    expect(t.canMove).toBe(false)
  })
  it('never lets a booking made after check-in time on its arrival day move', () => {
    const late = res({ checkIn: '2026-12-20', createdAt: '2026-12-20T15:00:00Z' })
    const t = stayTerms(late, '13:00', at('2026-12-20T16:00:00Z'))
    expect(t.canMove).toBe(false)
  })
  it('treats an unpaid reservation as free to cancel', () => {
    const held = res({ checkIn: '2026-12-20', createdAt: '2026-12-10T09:00:00Z', hold: { until: '2026-12-13T09:00:00Z', deposit: 70000 } })
    expect(stayTerms(held, '13:00', at('2026-12-11T09:00:00Z')).stage).toBe('unpaid')
  })
})
