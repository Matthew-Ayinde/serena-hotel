import { describe, expect, it } from 'vitest'
import { HOLD_HOURS, arrivalAt, fmtDeadline, holdActive, holdDeadline, holdExpired, holdSecured, timeLeft } from '@/lib/holds'

const H = 3_600_000
const now = Date.parse('2026-12-14T10:00:00Z') // 11:00 in Lagos

describe('reservation holds', () => {
  it('holds for 72 hours when arrival is far away', () => {
    expect(holdDeadline(now, '2026-12-30', '14:00')!.getTime()).toBe(now + HOLD_HOURS * H)
  })
  it('never holds past arrival (Lagos check-in time)', () => {
    const d = holdDeadline(now, '2026-12-15', '14:00')!
    expect(d.toISOString()).toBe('2026-12-15T13:00:00.000Z')
    expect(d.getTime()).toBe(arrivalAt('2026-12-15', '14:00').getTime())
  })
  it('refuses a hold with under 6 hours left', () => {
    expect(holdDeadline(now, '2026-12-14', '14:00')).toBeNull() // 3h away
    expect(holdDeadline(now, '2026-12-14', '17:00')).not.toBeNull() // exactly 6h away
  })
  it('knows when a hold is active, expired or secured', () => {
    const until = new Date(now + H).toISOString()
    expect(holdActive({ status: 'confirmed', hold: { until, deposit: 1 } }, now)).toBe(true)
    expect(holdActive({ status: 'confirmed', hold: { until, deposit: 1 } }, now + 2 * H)).toBe(false)
    expect(holdActive({ status: 'confirmed' }, now)).toBe(false)
    expect(holdActive({ status: 'cancelled', hold: { until, deposit: 1 } }, now)).toBe(false)
    expect(holdExpired({ status: 'cancelled', hold: { until, deposit: 1, expiredAt: until } })).toBe(true)
    expect(holdExpired({ status: 'cancelled', hold: { until, deposit: 1 } })).toBe(false)
    expect(holdSecured(50_000, 50_000)).toBe(true)
    expect(holdSecured(49_999, 50_000)).toBe(false)
    expect(holdSecured(0, 0)).toBe(false)
  })
  it('formats deadlines in hotel time and counts down', () => {
    expect(fmtDeadline('2026-12-17T13:30:00Z')).toBe('Thu 17 Dec, 2:30 pm WAT')
    expect(timeLeft(new Date(now + 2 * 24 * H + 4 * H), now)).toBe('2 days 4 hrs')
    expect(timeLeft(new Date(now + 5 * H + 12 * 60_000), now)).toBe('5 hrs 12 min')
    expect(timeLeft(new Date(now + 30_000), now)).toBe('1 min')
    expect(timeLeft(new Date(now - 1), now)).toBe('expired')
  })
})
