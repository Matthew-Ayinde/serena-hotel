import { expect, test, vi } from 'vitest'
import { operationsCommands } from '@/lib/server/commands/operations'
import { businessCommands } from '@/lib/server/commands/business'
import { allowed, type Ctx } from '@/lib/server/commands/context'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/db', () => ({ newId: () => 'new' }))

function setup(store = 'Bar store') {
  const tx = {
    get: vi.fn(async () => ({ store, name: 'Water', onHand: 10 })),
    insert: vi.fn(), set: vi.fn(), update: vi.fn(),
  }
  const ctx = { tx, user: { role: 'restaurant' }, settings: { permissions: { inventory: [] } }, log: vi.fn() } as unknown as Ctx
  async function run(name: keyof typeof businessCommands, payload: unknown) {
    const command = businessCommands[name]
    expect(allowed(ctx, command)).toBe(true)
    await command.run(ctx, command.schema.parse(payload))
  }
  return { run, tx }
}

const stock = { name: 'Water', unit: 'bottle', par: 12 }
const drink = { name: 'Water', station: 'Bar', price: 500, category: 'Drinks', active: true, recipe: [{ stockId: 'water', qty: 1 }] }

test('POS staff can add bar stock, receive deliveries and link a drink without Inventory', async () => {
  const { run, tx } = setup()
  await run('bar.saveStock', { ...stock, store: 'Main store', cost: 500 })
  expect(tx.insert).toHaveBeenCalledWith('stock', expect.objectContaining({ store: 'Bar store', cost: 0, onHand: 0 }))
  await run('stock.move', { stockId: 'water', kind: 'Received', qty: 4 })
  expect(tx.update).toHaveBeenCalledWith('stock', expect.anything(), { $inc: { onHand: 4 } })
  await run('entity.save', { entity: 'menu', data: drink })
  expect(tx.insert).toHaveBeenCalledWith('menu', expect.objectContaining(drink))
})

test('POS access alone cannot edit other stores, kitchen items or transfer stock', async () => {
  const { run, tx } = setup('Kitchen store')
  await expect(run('bar.saveStock', { ...stock, id: 'water' })).rejects.toThrow(/bar stock/)
  await expect(run('stock.move', { stockId: 'water', kind: 'Count', qty: 0 })).rejects.toThrow(/bar stock/)
  await expect(run('entity.save', { entity: 'menu', data: drink })).rejects.toThrow(/bar ingredients/)
  await expect(run('entity.save', { entity: 'menu', data: { ...drink, station: 'Kitchen' } })).rejects.toThrow(/bar items/)
  await expect(setup().run('stock.move', { stockId: 'water', kind: 'Transfer', qty: 1, toStore: 'Main store' })).rejects.toThrow(/transfers/)
  expect(tx.update).not.toHaveBeenCalled()
  expect(tx.set).not.toHaveBeenCalled()
})

test('inside stock and drinks stay separate from legacy outside records', async () => {
  const { run, tx } = setup('Inside bar store')
  await run('bar.saveStock', { ...stock, insideBar: true })
  expect(tx.insert).toHaveBeenCalledWith('stock', expect.objectContaining({ store: 'Inside bar store', onHand: 0 }))
  await run('stock.move', { stockId: 'water', kind: 'Received', qty: 3 })
  await run('entity.save', { entity: 'menu', data: { ...drink, insideBar: true } })
  await expect(run('entity.save', { entity: 'menu', data: drink })).rejects.toThrow(/bar ingredients/)
  await expect(setup().run('entity.save', { entity: 'menu', data: { ...drink, insideBar: true } })).rejects.toThrow(/bar ingredients/)
})

test('the server rejects drinks from the other bar even with a forged station', async () => {
  const command = operationsCommands['pos.save']
  for (const insideBar of [true, false]) {
    const ctx = { tx: { find: async () => [{ ...drink, insideBar, id: 'water' }] } } as unknown as Ctx
    for (const station of ['Bar', 'Kitchen']) {
      const payload = command.schema.parse({ outlet: insideBar ? 'Bar' : 'Inside bar', lines: [{ ...drink, station, itemId: 'water', qty: 1 }] })
      await expect(command.run(ctx, payload)).rejects.toThrow(/outlet/)
    }
  }
})
