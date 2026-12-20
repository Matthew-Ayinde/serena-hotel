import { expect, test, vi } from 'vitest'
import type { Db } from 'mongodb'
import type { Room } from '@/lib/types'
import { cardDetails, cardTask } from '@/lib/card-tasks'
import { seedDatabase } from '@/lib/server/seed'
import { frontdeskCommands } from '@/lib/server/commands/frontdesk'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/auth', () => ({ hashPassword: async () => 'test' }))
vi.mock('@/lib/server/db', () => ({ newId: vi.fn() }))
vi.mock('@/lib/server/mailer', () => ({}))

test.each([true, false])('32 physical rooms with sample data %s', async sample => {
  vi.stubEnv('SEED_SAMPLE_DATA', String(sample))
  let rooms: Room[] = []
  const db = { collection: (name: string) => ({
    insertMany(rows: Room[]) { if (name === 'rooms') rooms = rows },
    updateOne: vi.fn(), insertOne: vi.fn(),
  }) }
  try { await seedDatabase(db as unknown as Db) } finally { vi.unstubAllEnvs() }
  expect(rooms).toHaveLength(32)
  expect(new Set(rooms.map(r => r.number)).size).toBe(32)
  expect(rooms.map(r => Number(r.number))).toEqual([11, 10, 7, 2, 2].flatMap((length, floor) =>
    Array.from({ length }, (_, i) => (floor + 1) * 100 + i + 1)))
  const available = rooms.filter(r => r.active && r.hk !== 'ooo')
  expect(available).toHaveLength(sample ? 30 : 32)
  expect(rooms.filter(r => r.hk === 'ooo').map(r => r.number)).toEqual(sample ? ['208', '302'] : [])
  expect(['CLS','DLX','SDX','EDX','EXS'].map(t => rooms.filter(r => r.typeId === t).length)).toEqual([11,10,7,2,2])
})

test('staff cannot issue refunds or submit a negative payment', () => {
  expect(frontdeskCommands).not.toHaveProperty(['folio.refund'])
  expect(frontdeskCommands['folio.pay'].schema.safeParse({
    resId: 'booking', items: [{ method: 'Cash', amount: -100 }],
  }).success).toBe(false)
})

test('check-in accepts only manual payments and drops obsolete fields', () => {
  const { schema } = frontdeskCommands['reservation.checkIn']
  const stay = { id: 'booking', roomId: 'r101', keyCards: 1 }
  expect(schema.parse(stay)).toEqual(stay)
  for (const method of ['Card', 'Cash', 'Bank transfer']) {
    const payment = { method, amount: 100 }
    expect(schema.parse({ ...stay, signature: 'old', idNumber: '1234', payment: { ...payment, ref: 'old' } }))
      .toEqual({ ...stay, payment })
  }
  for (const method of ['Mobile money', 'Paystack']) {
    expect(schema.safeParse({ ...stay, payment: { method, amount: 100 } }).success).toBe(false)
  }
})

test('manual issue requires the current room, stay and count', async () => {
  const cmd = frontdeskCommands['reservation.recordCard']
  const stay = { roomId: 'r101', status: 'checked_in', keyCards: 0, cardRevision: 0 }
  const set = vi.fn()
  const log = vi.fn()
  const ctx = { tx: { get: (name: string) => name === 'rooms' ? { number: '101' } : stay, set }, log }
  const run = () => cmd.run(ctx as never, { id: 'test', roomId: 'r101', revision: 0, expected: 0 })
  await run()
  expect(set).toHaveBeenCalledWith('reservations', 'test', { keyCards: 1, cardsForCurrentStayDetails: 1 })
  stay.keyCards = 1
  await expect(run()).rejects.toThrow()
  stay.keyCards = 0
  stay.roomId = 'r102'
  await expect(run()).rejects.toThrow()
  stay.roomId = 'r101'
  stay.cardRevision = 1
  await expect(run()).rejects.toThrow()
  stay.cardRevision = 0
  stay.status = 'checked_out'
  await expect(run()).rejects.toThrow()
  expect(set).toHaveBeenCalledTimes(1)
  expect(log).toHaveBeenCalledTimes(1)
})

test('card queue distinguishes pending cards, changes and returns', () => {
  expect(cardTask({ status: 'checked_in', requestedCards: 2, cardsForCurrentStayDetails: 1 })).toBe('1 card pending')
  expect(cardTask({ status: 'checked_in', requestedCards: 1, cardsForCurrentStayDetails: 1 })).toBeNull()
  expect(cardTask({ status: 'checked_in', cardRevision: 1 })).toContain('Review')
  expect(cardTask({ status: 'checked_out', cardReturn: 'follow-up' })).toContain('return')
  expect(cardTask({ status: 'checked_out', cardReturn: 'loss-reported' })).toBeNull()
})

test('card return follow-up records staff outcome once for an open checkout', async () => {
  const cmd = frontdeskCommands['reservation.resolveCardReturn']
  const stay = { roomId: 'r101', status: 'checked_out', cardReturn: 'follow-up' }
  const set = vi.fn()
  const log = vi.fn()
  const ctx = { tx: { get: (name: string) => name === 'rooms' ? { number: '101' } : stay, set }, log }
  const run = () => cmd.run(ctx as never, { id: 'test', outcome: 'returned' })
  await run()
  expect(set).toHaveBeenCalledWith('reservations', 'test', { cardReturn: 'returned' })
  stay.cardReturn = 'returned'
  await expect(run()).rejects.toThrow()
  expect(log).toHaveBeenCalledTimes(1)
})

test('CardLock details include only the current room, dates and outstanding count', () => {
  const stay = { status: 'checked_in' as const, roomId: 'r101', checkIn: '2026-12-19', checkOut: '2026-12-21',
    requestedCards: 2, cardsForCurrentStayDetails: 1, guestId: 'private' }
  expect(cardDetails(stay, '101')).toEqual([
    ['Room', '101'], ['Arrival', '2026-12-19'], ['Departure', '2026-12-21'], ['Cards pending', '1'],
  ])
  expect(cardDetails({ ...stay, cardsForCurrentStayDetails: 3 }, '101')?.[3][1]).toBe('0')
  expect(cardDetails({ ...stay, status: 'checked_out' }, '101')).toBeNull()
  expect(cardDetails({ ...stay, roomId: null }, '-')).toBeNull()
})
