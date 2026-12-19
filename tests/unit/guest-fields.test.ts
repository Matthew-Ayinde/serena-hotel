import { expect, test, vi } from 'vitest'
import { adminCommands } from '@/lib/server/commands/admin'
import { newReservationSchema } from '@/lib/server/commands/reservations'
import { paymentSchema, recordPayments, type Ctx } from '@/lib/server/commands/context'
import type { Reservation } from '@/lib/types'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/auth', () => ({}))
vi.mock('@/lib/server/db', () => ({ newId: () => 'test' }))
vi.mock('@/lib/server/mailer', () => ({}))

test('registration and reservations accept contact details and ignore retired guest fields', () => {
  const contact = { firstName: 'Test', lastName: 'Guest', email: '', phone: '08000000000' }
  const legacy = { ...contact, company: 'Old account', nationality: 'Example' }
  for (const input of [contact, legacy]) {
    expect(newReservationSchema.shape.guest.parse(input)).toEqual(contact)
    expect(adminCommands['guest.create'].schema.parse(input)).toEqual(contact)
    expect(adminCommands['guest.update'].schema.parse({ id: 'g', patch: input })).toEqual({ id: 'g', patch: contact })
  }
})

test('split payments work without a company or an open shift', async () => {
  expect(paymentSchema.safeParse({ method: 'City ledger', amount: 1000 }).success).toBe(false)
  const insert = vi.fn()
  const tx = { get: async () => ({ firstName: 'Test', lastName: 'Guest' }), insert }
  const ctx = { tx, user: { id: 'staff' }, log: vi.fn() } as unknown as Ctx
  const res = { id: 'r', guestId: 'g' } as Reservation
  const total = await recordPayments(ctx, res, [{ method: 'Card', amount: 1000 }, { method: 'Cash', amount: 500 }])
  expect(total).toBe(1500)
  expect(insert).toHaveBeenCalledTimes(2)
  for (const [collection, payment] of insert.mock.calls) {
    expect(collection).toBe('payments')
    expect(payment.by).toBe('staff')
    expect(payment).not.toHaveProperty('company')
    expect(payment).not.toHaveProperty('shiftId')
  }
})
