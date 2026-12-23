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
