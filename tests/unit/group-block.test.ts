import { expect, it, vi } from 'vitest'
import { reservationCommands } from '@/lib/server/commands/reservations'
import type { Ctx } from '@/lib/server/commands/context'
import type { Group, Guest, Reservation } from '@/lib/types'

vi.mock('server-only', () => ({}))

const create = reservationCommands['group.create']
const data = {
  name: 'Conference', contact: 'John Doe', phone: '', email: '',
  checkIn: '2027-01-11', checkOut: '2027-01-13', cutoff: '2027-01-04',
  allocations: [
    { guestName: 'Jane Doe', typeId: 'classic', rate: 30000 },
    { guestName: 'Joe Smith', typeId: 'deluxe', rate: 40000 },
    { guestName: '', typeId: 'suite', rate: 60000 },
  ],
}

function setup() {
  const records = { reservations: [] as Reservation[], guests: [] as Guest[], groups: [] as Group[] }
  const tx = {
    get: (collection: string, id: string) => collection === 'groups' ? records.groups[0] : { id, name: id },
    lock: vi.fn(), count: () => 1, counter: () => records.reservations.length,
    find: () => records.reservations,
    insert: (collection: keyof typeof records, doc: never) => records[collection].push(doc),
    set: vi.fn(),
  }
  const ctx = { tx, today: '2027-01-01', settings: { hotel: { codePrefix: 'QA' } }, user: { id: 'staff' }, log: vi.fn() } as unknown as Ctx
  return { ctx, tx, ...records }
}

it('keeps each room with its guest and releases only unnamed holds', async () => {
  const { ctx, reservations, guests, groups, tx } = setup()
  await create.run(ctx, create.schema.parse(data))
  expect(reservations.map(({ guestId, typeId, rate, groupId }) =>
    [guests.find(g => g.id === guestId)?.firstName, typeId, rate, groupId]
  )).toEqual([
    ['Jane', 'classic', 30000, groups[0].id],
    ['Joe', 'deluxe', 40000, groups[0].id],
    ['John', 'suite', 60000, groups[0].id],
  ])
  await reservationCommands['group.release'].run(ctx, { id: groups[0].id })
  expect(tx.set).toHaveBeenCalledTimes(1)
  expect(tx.set).toHaveBeenCalledWith('reservations', reservations[2].id, expect.objectContaining({ status: 'cancelled' }))
})

it('checks combined demand before creating any records', async () => {
  const { ctx, groups, guests, reservations } = setup()
  const [a, b] = data.allocations
  await expect(create.run(ctx, create.schema.parse({ ...data, allocations: [a, b, b] }))).rejects.toThrow(/Only 1 deluxe/)
  expect([...groups, ...guests, ...reservations]).toHaveLength(0)
})
