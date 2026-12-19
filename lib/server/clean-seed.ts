import { defaultSettings, HALLS_DEFAULT, ROOM_COUNTS, ROOM_TYPES_DEFAULT } from '../defaults'
import { initialsOf } from '../format'
import type { Room, StaffUser } from '../types'

/** Only property configuration and one initial administrator. */
export function cleanSeed(today: string, admin: { name: string; email: string; passwordHash: string }) {
  const rooms: Room[] = ROOM_TYPES_DEFAULT.flatMap((type, index) =>
    Array.from({ length: ROOM_COUNTS[type.id] ?? 0 }, (_, i) => {
      const number = `${index + 1}${String(i + 1).padStart(2, '0')}`
      return { id: 'r' + number, number, floor: index + 1, typeId: type.id, hk: 'clean' as const, active: true }
    }),
  )
  const manager: StaffUser & { passwordHash: string } = {
    id: 'u-gm', ...admin, role: 'manager', active: true, mustChangePassword: true,
    initials: initialsOf(admin.name), title: 'Administrator', department: 'Management',
  }
  return {
    roomTypes: ROOM_TYPES_DEFAULT, rooms, halls: HALLS_DEFAULT, staff: [manager],
    settings: [{ id: 'main', ...defaultSettings(today), testimonials: [] }],
  }
}
