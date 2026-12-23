import { expect, test, vi } from 'vitest'
import { INSPECTION_CHECKLIST } from '@/lib/defaults'
import { ROLES, type Role } from '@/lib/types'
import { queueTurnover } from '@/lib/server/commands/housekeeping'
import { allowed, type Ctx } from '@/lib/server/commands/context'
import { operationsCommands as ops } from '@/lib/server/commands/operations'
import { businessCommands as business } from '@/lib/server/commands/business'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/auth', () => ({}))
vi.mock('@/lib/server/mailer', () => ({}))
vi.mock('@/lib/server/uploads', () => ({}))
vi.mock('@/lib/server/db', () => ({ newId: () => 'new' }))

function context(role: Role = 'housekeeping_supervisor') {
  const records = {
    tasks: { id: 'task', type: 'Departure clean', status: 'todo', roomId: 'room', assignee: '' },
    rooms: { id: 'room', number: '101', hk: 'dirty' },
    staff: { id: 'worker', role: 'housekeeping', active: true },
    requests: { dept: 'Housekeeping' },
    lostFound: { item: 'Keys' },
  }
  const tx = {
    get: (collection: keyof typeof records) => records[collection],
    set: (collection: keyof typeof records, id: string, fields: object) => Object.assign(records[collection], fields),
    insert: vi.fn(), remove: vi.fn(), find: vi.fn().mockResolvedValue([]),
  }
  const ctx = { tx, settings: { permissions: { housekeeping: ROLES } }, user: { id: 'actor', role, title: 'Housekeeping Supervisor' }, log: vi.fn() } as unknown as Ctx
  return { ctx, records, tx }
}

test.each(ROLES)('housekeeping command permissions for %s', async role => {
  const { ctx } = context(role)
  const authorised = role === 'housekeeping_supervisor' || role === 'manager'
  for (const cmd of [ops['task.start'], ops['task.assign'], ops['task.create'], ops['task.complete'], ops['room.setHk'], ops['minibar.post']]) {
    expect(allowed(ctx, cmd)).toBe(authorised)
  }
  for (const entity of ['lostFound', 'request']) {
    const deletion = business['entity.delete'].run(ctx, { entity, id: 'record' })
    if (!authorised) await expect(deletion).rejects.toThrow()
    else await expect(deletion).resolves.toBeUndefined()
  }
})

test('supervisor tracks cleaning for an attendant, then signs off a complete inspection', async () => {
  const { ctx, records } = context()
  const id = 'task'
  await ops['task.assign'].run(ctx, { id, assignee: 'worker' })
  await expect(ops['task.complete'].run(ctx, { id })).rejects.toThrow(/Start cleaning/)
  await ops['task.start'].run(ctx, { id })
  await ops['task.complete'].run(ctx, { id })
  expect(records.tasks).toMatchObject({ status: 'done', assignee: 'worker' })
  expect(records.rooms.hk).toBe('clean')
  Object.assign(records.tasks, { type: 'Inspection', status: 'todo' })
  await expect(ops['task.assign'].run(ctx, { id, assignee: 'worker' })).rejects.toThrow(/supervisors/)
  await expect(ops['task.complete'].run(ctx, { id })).rejects.toThrow(/checklist/)
  await expect(ops['task.complete'].run(ctx, { id, checklist: [] })).rejects.toThrow(/checklist/)
  await ops['task.complete'].run(ctx, { id, checklist: INSPECTION_CHECKLIST.map(item => ({ item, done: true })) })
  expect(records.rooms.hk).toBe('inspected')
  expect(records.tasks.assignee).toBe('actor')
})

test('front desk routes an open request, then management or the supervisor can resolve it', async () => {
  const { ctx, tx } = context('frontdesk')
  const data = { guestName: 'Guest', kind: 'Request', text: 'Extra pillow', dept: 'Housekeeping', priority: 'normal', status: 'open' }
  const save = business['entity.save'].run
  await save(ctx, { entity: 'request', data })
  expect(tx.insert).toHaveBeenCalledOnce()
  const update = { entity: 'request', id: 'new', data: { ...data, status: 'resolved' } }
  await expect(save(ctx, update)).rejects.toThrow(/supervisor/)
  await expect(save(ctx, { ...update, data: { ...data, dept: 'Maintenance' } })).rejects.toThrow(/supervisor/)
  await expect(save(context('manager').ctx, update)).resolves.toEqual({ id: 'new' })
  await expect(save(context().ctx, update)).resolves.toEqual({ id: 'new' })
})

test('automatic turnover goes to the queue and supersedes unfinished stay-over work', async () => {
  const { ctx, tx, records } = context('frontdesk')
  await queueTurnover(ctx, 'room', 'Departure')
  expect(tx.insert).toHaveBeenCalledWith('tasks', expect.objectContaining({ assignee: '', roomId: 'room', status: 'todo' }))
  Object.assign(records.tasks, { type: 'Stay-over', status: 'in_progress', assignee: 'worker' })
  tx.find.mockResolvedValue([records.tasks])
  await queueTurnover(ctx, 'room', 'Departure')
  expect(tx.insert).toHaveBeenCalledOnce()
  expect(records.tasks).toMatchObject({ type: 'Departure clean', status: 'todo', assignee: '' })
})

test.each(['manager', 'housekeeping_supervisor'] as const)('%s can clean and inspect without attendants', async role => {
  const { ctx, records } = context(role)
  records.staff.role = role
  records.staff.id = ctx.user.id
  const id = records.tasks.id
  await ops['task.start'].run(ctx, { id })
  await ops['task.complete'].run(ctx, { id })
  expect(records.tasks.assignee).toBe(ctx.user.id)
  expect(records.rooms.hk).toBe('clean')
  Object.assign(records.tasks, { type: 'Inspection', status: 'todo', assignee: '' })
  await ops['task.assign'].run(ctx, { id, assignee: ctx.user.id })
  await ops['task.complete'].run(ctx, { id, checklist: INSPECTION_CHECKLIST.map(item => ({ item, done: true })) })
  expect(records.tasks.assignee).toBe(ctx.user.id)
  expect(records.rooms.hk).toBe('inspected')
})

test('supervisors can manage maintenance even with old permissions, attendants cannot', () => {
  expect(ROLES).not.toContain('maintenance')
  for (const role of ['housekeeping_supervisor', 'housekeeping'] as const) {
    const { ctx } = context(role)
    ctx.settings.permissions.maintenance = ['frontdesk', 'housekeeping']
    for (const command of [ops['maintenance.report'], ops['maintenance.update'], ops['preventive.done'], ops['room.returnToService']]) {
      expect(allowed(ctx, command)).toBe(role === 'housekeeping_supervisor')
    }
  }
})

test('only active supervisors and managers can be assigned repairs', async () => {
  const { ctx, records } = context()
  Object.assign(records, { maintenance: { id: 'fault', issue: 'Leak' } })
  const assign = () => ops['maintenance.update'].run(ctx, { id: 'fault', assignee: 'worker' })
  await expect(assign()).rejects.toThrow(/active supervisor/)
  records.staff.role = 'housekeeping_supervisor'
  await expect(assign()).resolves.toBeUndefined()
  records.staff.active = false
  await expect(assign()).rejects.toThrow(/active supervisor/)
})

test('a supervisor can resolve a maintenance request but cannot take over another team’s request', async () => {
  const { ctx, records } = context()
  const data = { guestName: 'Guest', kind: 'Request', text: 'Leaky tap', dept: 'Maintenance', priority: 'normal', status: 'resolved' }
  const resolve = () => business['entity.save'].run(ctx, { entity: 'request', id: 'r', data })
  records.requests.dept = 'Maintenance'
  await expect(resolve()).resolves.toEqual({ id: 'r' })
  records.requests.dept = 'Restaurant'
  await expect(resolve()).rejects.toThrow(/original team/)
})
