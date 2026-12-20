import { expect, test, vi } from 'vitest'
import { DEFAULT_HOTEL } from '@/lib/defaults'
import { businessCommands } from '@/lib/server/commands/business'
import type { Ctx } from '@/lib/server/commands/context'
import { sendMail } from '@/lib/server/mailer'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/db', () => ({ newId: () => 'new' }))
vi.mock('@/lib/server/mailer', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/server/mailer')>(), sendMail: vi.fn(),
}))

test('one admin report after commit for two suppliers, no report for stale stock', async () => {
  vi.stubEnv('ADMIN_EMAIL', 'admin@example.org')
  try {
    const items = ['Rice', 'Oil'].map(name => ({
      id: name, name, supplier: name + ' depot', store: 'Kitchen', unit: 'pack', onHand: 2, par: 5, cost: 100,
    }))
    const after = vi.fn()
    const tx = { find: async () => items, counter: vi.fn().mockResolvedValueOnce(301).mockResolvedValue(302), insert: vi.fn() }
    const ctx = { after, tx, settings: { hotel: DEFAULT_HOTEL }, user: { name: 'Storekeeper' }, today: '2026-12-20', log: vi.fn() } as unknown as Ctx
    const command = businessCommands['po.create']
    const payload = command.schema.parse({ orders: items.map(i => ({
      supplier: i.supplier, lines: [{ stockId: i.id, qty: 8, cost: i.cost }],
    })) })
    await command.run(ctx, payload)
    expect(tx.insert).toHaveBeenCalledTimes(2)
    expect(after).toHaveBeenCalledTimes(1)
    expect(sendMail).not.toHaveBeenCalled()
    await after.mock.calls[0][0]()
    expect(sendMail).toHaveBeenCalledTimes(1)
    const mail = vi.mocked(sendMail).mock.calls[0][0]
    expect(mail.to).toBe('admin@example.org')
    for (const value of ['PO-000301', 'PO-000302', 'Rice depot', 'Oil depot', 'Short 3', 'Order 8', '1,600']) {
      expect(mail.text).toContain(value)
    }
    items[0].onHand = 5
    await expect(command.run(ctx, payload)).rejects.toThrow('Stock changed')
    expect(after).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllEnvs()
  }
})
