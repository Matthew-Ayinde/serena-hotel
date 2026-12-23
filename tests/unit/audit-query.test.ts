import { expect, test, vi } from 'vitest'
import { GET } from '@/app/api/staff/query/route'

const cursor = {
  find: vi.fn().mockReturnThis(),
  sort: vi.fn().mockReturnThis(),
  skip: vi.fn().mockReturnThis(),
  limit: vi.fn().mockReturnThis(),
  toArray: () => [],
  countDocuments: vi.fn().mockResolvedValue(81),
  distinct: () => [],
}

vi.mock('@/lib/server/db', () => ({
  getDb: () => ({ collection: () => cursor }),
  outAll: (rows: unknown[]) => rows,
}))
vi.mock('@/lib/server/http', () => ({
  handle: (fn: unknown) => fn,
  requireStaff: () => ({ user: { role: 'manager' }, settings: {} }),
  json: (data: unknown) => Response.json(data),
  bad: (error: string) => Response.json({ error }, { status: 400 }),
}))

const audit = (params: string) => GET(new Request('http://localhost/api/staff/query?type=audit&' + params))

test('pages a filtered audit log in stable order using inclusive Lagos dates', async () => {
  const response = await audit('page=4&limit=25&from=2026-12-23&to=2026-12-23&module=HR&user=u1&q=A.B')
  expect(await response.json()).toMatchObject({ total: 81 })
  expect(cursor.skip).toHaveBeenCalledWith(75)
  expect(cursor.limit).toHaveBeenCalledWith(25)
  expect(cursor.sort).toHaveBeenCalledWith({ at: -1, _id: -1 })
  const match = cursor.countDocuments.mock.calls[0][0]
  expect(cursor.find).toHaveBeenCalledWith(match)
  expect(match).toMatchObject({
    module: 'HR', userId: 'u1',
    at: { $gte: '2026-12-22T23:00:00.000Z', $lt: '2026-12-23T23:00:00.000Z' },
    $or: expect.arrayContaining([{ ref: { $regex: 'A\\.B', $options: 'i' } }]),
  })
})

test.each(['page=0', 'page=1.5', 'from=2026-02-30', 'from=2026-12-23&to=2026-12-22'])('rejects invalid audit parameters %s', async (params) => {
  expect((await audit(params)).status).toBe(400)
})
