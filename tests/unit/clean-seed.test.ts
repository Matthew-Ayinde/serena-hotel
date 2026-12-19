import { expect, test } from 'vitest'
import { cleanSeed } from '../../lib/server/clean-seed'
import { TOTAL_ROOMS } from '../../lib/defaults'

test('clean setup has only configuration, available rooms and a single manager', () => {
  const seed = cleanSeed('2026-12-19', { name: 'Test Manager', email: 'test@example.org', passwordHash: 'test-hash' })
  expect(Object.keys(seed)).toEqual(['roomTypes', 'rooms', 'halls', 'staff', 'settings'])
  expect(seed.staff).toHaveLength(1)
  expect(seed.staff[0]).toMatchObject({ role: 'manager', active: true, mustChangePassword: true })
  expect(seed.rooms).toHaveLength(TOTAL_ROOMS)
  expect(new Set(seed.rooms.map(r => r.number)).size).toBe(TOTAL_ROOMS)
  expect(seed.rooms.every(r => r.active && r.hk === 'clean' && seed.roomTypes.some(t => t.id === r.typeId && t.rate > 0))).toBe(true)
  expect(seed.settings[0]).toMatchObject({ businessDate: '2026-12-19', testimonials: [] })
})
