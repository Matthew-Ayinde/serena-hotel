import { MongoMemoryServer } from 'mongodb-memory-server'
import { MongoClient } from 'mongodb'
import { expect, test } from 'vitest'
import { mergeMaintenanceRole } from '@/lib/server/merge-maintenance'

// Opt in because this starts a temporary local MongoDB process.
test.runIf(process.env.TEST_MONGO === '1')('upgrades existing staff and security settings once without losing assignments', async () => {
  const server = await MongoMemoryServer.create()
  const client = new MongoClient(server.getUri())
  try {
    const db = client.db('role_upgrade')
    const supervisor = 'housekeeping_supervisor'
    const staff = db.collection<{ _id: string; role: string; active: boolean }>('staff')
    await staff.insertMany([
      { _id: 'tech', role: 'maintenance', active: true },
      { _id: 'inactive', role: 'maintenance', active: false },
      { _id: 'supervisor', role: supervisor, active: true },
      { _id: 'worker', role: 'housekeeping', active: true },
    ])
    await db.collection('sessions').insertMany(['tech', 'worker', 'supervisor'].map(userId => ({ userId })))
    await db.collection('maintenance').insertOne({ assignee: 'tech' })
    await db.collection('settings').insertOne({
      _id: 'main' as never,
      permissions: { maintenance: ['manager', 'maintenance', 'frontdesk'], reports: ['accountant', 'maintenance'] },
      security: { twoFactorRoles: ['manager', 'maintenance'] },
    })
    await Promise.all([mergeMaintenanceRole(db), mergeMaintenanceRole(db)])
    expect(await staff.countDocuments({ role: supervisor })).toBe(3)
    expect(await staff.findOne({ _id: 'inactive' })).toMatchObject({ active: false, role: supervisor })
    expect(await staff.findOne({ _id: 'worker' })).toMatchObject({ role: 'housekeeping' })
    expect(await db.collection('maintenance').findOne()).toMatchObject({ assignee: 'tech' })
    expect(await db.collection('sessions').distinct('userId')).toEqual(['worker'])
    expect(await db.collection('settings').findOne()).toMatchObject({
      permissions: { maintenance: ['manager', 'frontdesk', supervisor], reports: ['accountant'] },
      security: { twoFactorRoles: ['manager', supervisor] },
    })
    await db.collection('sessions').insertOne({ userId: 'tech' })
    await mergeMaintenanceRole(db)
    expect(await db.collection('sessions').countDocuments({ userId: 'tech' })).toBe(1)
  } finally {
    await client.close()
    await server.stop()
  }
}, 30000)
