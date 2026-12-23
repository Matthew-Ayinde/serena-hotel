import 'server-only'
import { nowISO } from '../../dates'
import type { StaffUser, Task } from '../../types'
import { newId } from '../db'
import { canManageHousekeeping } from '../../permissions'
import { fail, mustGet, type Ctx } from './context'

export async function checkMaintenanceAssignee(ctx: Ctx, id: string) {
  const staff = await mustGet<StaffUser>(ctx, 'staff', id, 'Staff member')
  if (!staff.active || !canManageHousekeeping(staff.role)) fail('Choose an active supervisor or manager.')
}

/** A departure or repair supersedes any unfinished clean for the same room. */
export async function queueTurnover(ctx: Ctx, roomId: string, note: string) {
  const [pending] = await ctx.tx.find<Task>('tasks', {
    roomId, type: { $ne: 'Inspection' }, status: { $ne: 'done' },
  }, { limit: 1 })
  const task = { roomId, type: 'Departure clean', assignee: '', status: 'todo', date: ctx.today, note } as const
  if (pending) {
    await ctx.tx.set('tasks', pending.id, { ...task, note: [pending.note, note].filter(Boolean).join(' · ') }, ['startedAt'])
  } else {
    await ctx.tx.insert('tasks', { ...task, id: newId('t_'), createdAt: nowISO() })
  }
}
