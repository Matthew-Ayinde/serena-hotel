import type { Db } from 'mongodb'
import { DEFAULT_PERMISSIONS } from '../permissions'

const supervisor = 'housekeeping_supervisor'

/** Run before staff authentication. Keep staff IDs, history and assignments intact.
 * Mark completion last so an interrupted upgrade can safely run again. */
export async function mergeMaintenanceRole(db: Db) {
  const settings = db.collection('settings')
  const filter = { _id: 'main' as never, maintenanceRoleMerged: { $ne: true } }
  const current = await settings.findOne(filter, { projection: { permissions: 1, 'security.twoFactorRoles': 1 } })
  if (!current) return

  const roles = new Set<string>(current.security?.twoFactorRoles ?? [])
  const requireSupervisorCode = roles.delete('maintenance')
  const newCodeRequirement = requireSupervisorCode && !roles.has(supervisor)
  if (requireSupervisorCode) roles.add(supervisor)

  // Retired role grants outside Maintenance must not widen supervisor access.
  const permissions: Record<string, string[]> = { ...DEFAULT_PERMISSIONS, ...current.permissions }
  for (const [screen, grants] of Object.entries(permissions)) {
    permissions[screen] = grants.filter(role => role !== 'maintenance')
  }
  permissions.housekeeping = DEFAULT_PERMISSIONS.housekeeping
  permissions.maintenance = [...new Set([...permissions.maintenance, supervisor])]

  const staff = db.collection('staff')
  const affected = await staff.distinct('_id', { role: { $in: newCodeRequirement ? ['maintenance', supervisor] : ['maintenance'] } })
  if (affected.length) await db.collection('sessions').deleteMany({ userId: { $in: affected } })
  await staff.updateMany({ role: 'maintenance' }, { $set: { role: supervisor, _u: new Date() } })
  await settings.updateOne(filter, { $set: {
    permissions, 'security.twoFactorRoles': [...roles], maintenanceRoleMerged: true, _u: new Date(),
  } })
}
