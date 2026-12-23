import { expect, test, vi } from 'vitest'
import { checkoutClock, departureStage, pendingDepartures } from '@/lib/departures'
import { reservationCommands } from '@/lib/server/commands/reservations'
import type { Ctx } from '@/lib/server/commands/context'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/db', () => ({ newId: vi.fn() }))
vi.mock('@/lib/server/auth', () => ({}))
vi.mock('@/lib/server/mailer', () => ({}))

const day = '2026-12-21'
const at = (time: string) => Date.parse(day + 'T' + time + '+01:00')

test.each([
  ['05:00:00', 'summary'], ['08:59:59', 'summary'],
  ['09:00:00', 'morning'], ['10:59:59', 'morning'],
  ['11:00:00', 'contact'], ['11:59:59', 'contact'],
  ['12:00:00', 'due'], ['12:00:59', 'due'], ['12:01:00', 'overdue'],
  ['23:59:59', 'overdue'],
])('checkout reminder at %s Lagos time', (time, stage) => {
  expect(departureStage(day, '12:00', at(time))).toBe(stage)
})

test('hotel time overrides noon and urgent stages take priority', () => {
  expect(departureStage(day, '13:30', at('12:29:59'))).toBe('morning')
  expect(departureStage(day, '13:30', at('12:30:00'))).toBe('contact')
  expect(departureStage(day, '09:30', at('09:00:00'))).toBe('contact')
  expect(departureStage(day, '09:00', at('09:00:00'))).toBe('due')
  expect(checkoutClock('')).toBe('12:00')
  expect(checkoutClock('25:00')).toBe('12:00')
})

test('a 20-night stay remains visible past midnight until checkout or extension', () => {
  const stay = { status: 'checked_in' as const, checkIn: '2026-12-01', checkOut: day }
  expect(pendingDepartures([stay], '2026-12-20')).toEqual([])
  expect(pendingDepartures([stay], day)).toEqual([stay])
  expect(departureStage(day, '12:00', Date.parse('2026-12-22T03:59:59Z'))).toBe('overdue')
  const later = { ...stay, checkOut: '2026-12-22' }
  expect(pendingDepartures([later, stay], later.checkOut)).toEqual([stay, later])
  expect(pendingDepartures([later, { ...stay, status: 'checked_out' }, { ...stay, status: 'confirmed' }], day)).toEqual([])
})

test('stale extension and same-day requests cannot overwrite updated departures', async () => {
  const tx = { get: () => ({ status: 'checked_in', checkOut: day }), set: vi.fn() }
  const ctx = { today: day, tx } as unknown as Ctx
  for (const [expectedCheckOut, checkOut] of [['2026-12-20', '2026-12-22'], [day, day]]) {
    await expect(reservationCommands['reservation.amend'].run(ctx, { id: 'stay', expectedCheckOut, checkOut })).rejects.toThrow(/Review the current departure/)
  }
  expect(tx.set).not.toHaveBeenCalled()
})
