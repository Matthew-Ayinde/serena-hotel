import { expect, it, vi } from 'vitest'
import { adminCommands } from '@/lib/server/commands/admin'

vi.mock('server-only', () => ({}))

const staff = {
  name: 'Test Agent',
  email: 'agent@example.com',
  title: 'Front Office Agent',
  role: 'frontdesk',
  salary: 280000,
  active: true,
}

it('accepts staff creation without a department and ignores it on legacy edits', () => {
  const schema = adminCommands['staff.save'].schema
  expect(schema.parse(staff)).toEqual(staff)
  const edit = { ...staff, id: 'u-test' }
  expect(schema.parse({ ...edit, department: 'Front office' })).toEqual(edit)
})

it('offers the merged role and rejects new accounts or grants for the retired role', () => {
  const schema = adminCommands['staff.save'].schema
  expect(schema.safeParse({ ...staff, role: 'housekeeping_supervisor' }).success).toBe(true)
  expect(schema.safeParse({ ...staff, role: 'maintenance' }).success).toBe(false)
  expect(adminCommands['settings.permission'].schema.safeParse({ screen: 'maintenance', role: 'maintenance', allowed: true }).success).toBe(false)
})
