import { expect, test, vi } from 'vitest'
import { businessDateAt } from '@/lib/dates'
import { nightAudit } from '@/lib/server/nightAudit'
import type { Ctx } from '@/lib/server/commands/context'
import { businessCommands } from '@/lib/server/commands/business'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/mailer', () => ({}))
vi.mock('@/lib/server/db', () => ({ newId: () => 'fixture' }))

test.each([
  ['2026-12-22T22:59:59Z', '2026-12-22'],
  ['2026-12-22T23:00:00Z', '2026-12-22'],
  ['2026-12-23T03:59:59.999Z', '2026-12-22'],
  ['2026-12-23T04:00:00Z', '2026-12-23'],
  ['2027-01-01T03:59:59Z', '2026-12-31'],
  ['2027-01-01T04:00:00Z', '2027-01-01'],
  ['2028-03-01T03:00:00Z', '2028-02-29'],
  ['2026-03-01T03:00:00Z', '2026-02-28'],
])('Lagos cutoff at %s opens at most %s', (utc, expected) => {
  expect(businessDateAt(new Date(utc))).toBe(expected)
})

function fixture(now = '2026-12-23T04:00:00Z') {
  const today = '2026-12-22'
  const replaceOne = vi.fn()
  const tx = {
    update: vi.fn().mockResolvedValue(1),
    find: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    insert: vi.fn(), set: vi.fn(), touched: new Set(),
    db: { collection: () => ({ replaceOne }) },
  }
  const log = vi.fn()
  const ctx = { today, now, tx, log, user: { id: 'desk' }, settings: { businessDate: today } } as unknown as Ctx
  return { ctx, tx, log, today, replaceOne }
}

test('no mutation before cutoff or after a stale confirmation', async () => {
  const { ctx, tx, today } = fixture('2026-12-23T03:59:59Z')
  await expect(nightAudit(ctx, today)).rejects.toThrow(/5:00/)
  await expect(nightAudit(ctx, '2026-12-21')).rejects.toThrow(/changed/)
  expect(tx.update).not.toHaveBeenCalled()
})

test.each(['2026-12-23T04:00:00Z', '2026-12-29T16:00:00Z'])('opens only one date even when delayed at %s', async now => {
  const { ctx, tx, log, today, replaceOne } = fixture(now)
  tx.find.mockResolvedValueOnce([{ postedNights: [today] }])
    .mockResolvedValueOnce([{ id: 'miss' }])
    .mockResolvedValueOnce([{ hk: 'clean' }, { hk: 'ooo' }])
    .mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ roomId: '101' }, { roomId: '102' }])
    .mockResolvedValueOnce([{ roomId: '102' }])
  await expect(nightAudit(ctx, today)).resolves.toEqual({ next: '2026-12-23', posted: 0, noShows: 1 })
  expect(tx.set).toHaveBeenCalledWith('reservations', 'miss', { status: 'no_show' })
  expect(tx.insert).toHaveBeenCalledTimes(1)
  expect(tx.insert).toHaveBeenCalledWith('tasks', expect.objectContaining({ roomId: '101', date: '2026-12-23', type: 'Stay-over', assignee: '' }))
  expect(replaceOne.mock.calls[0][1]).toMatchObject({ date: today, roomsAvailable: 1, noShows: 1 })
  expect(tx.update.mock.calls.at(-1)?.[2].$set).toEqual({ lastAuditDate: today, businessDate: '2026-12-23' })
  expect(log).toHaveBeenCalledWith('System', 'Night audit closed', expect.any(String), today, 'desk')
})

test('a failed date claim stops before any billing', async () => {
  const { ctx, tx, today } = fixture()
  tx.update.mockResolvedValueOnce(0)
  await expect(nightAudit(ctx, today)).rejects.toThrow(/already closing/)
  expect(tx.find).not.toHaveBeenCalled()
})

test('a failed standalone close releases its claim without advancing', async () => {
  const { ctx, tx, today, log } = fixture()
  tx.find.mockRejectedValueOnce(new Error('read failed'))
  await expect(nightAudit(ctx, today)).rejects.toThrow('read failed')
  expect(tx.update.mock.calls.at(-1)?.[2]).toEqual({ $unset: { auditLease: '' } })
  expect(log).not.toHaveBeenCalled()
})

test('roster command is removed and daily notes use the open date', async () => {
  expect(businessCommands).not.toHaveProperty('roster.set')
  const { ctx, tx, today } = fixture()
  ctx.user.role = 'frontdesk'
  await businessCommands['entity.save'].run(ctx, { entity: 'handover', data: { note: 'Drawer counted', cashCounted: 4500, shift: 'Morning' } })
  const saved = tx.insert.mock.calls[0][1]
  expect(saved).toMatchObject({ businessDate: today, by: 'desk', cashCounted: 4500 })
  expect(saved).not.toHaveProperty('shift')
})
