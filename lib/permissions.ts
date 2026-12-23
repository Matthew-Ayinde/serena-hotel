import type { Role } from './types'

export const ROLE_LABEL: Record<Role, string> = {
  manager: 'Management',
  frontdesk: 'Front office',
  housekeeping: 'Room attendant',
  housekeeping_supervisor: 'Housekeeping & maintenance supervisor',
  restaurant: 'Restaurant & bar',
  storekeeper: 'Stores',
  accountant: 'Accounts',
}

/** Screens are keyed by their first path segment under /staff. */
export type Screen =
  | 'dashboard'
  | 'front-desk'
  | 'reservations'
  | 'folio'
  | 'guests'
  | 'housekeeping'
  | 'maintenance'
  | 'pos'
  | 'services'
  | 'inventory'
  | 'accounting'
  | 'reports'
  | 'rates'
  | 'hr'
  | 'audit'
  | 'settings'

export const SCREEN_LABELS: Record<Screen, string> = {
  dashboard: 'Dashboard',
  'front-desk': 'Front desk',
  reservations: 'Reservations calendar',
  folio: 'Guest bills (folios)',
  guests: 'Guests',
  housekeeping: 'Housekeeping',
  maintenance: 'Maintenance',
  pos: 'Restaurant & bar till',
  services: 'Spa, tours & services',
  inventory: 'Inventory & purchasing',
  accounting: 'Accounting',
  reports: 'Reports',
  rates: 'Rooms & rates',
  hr: 'Staff & HR',
  audit: 'Audit log',
  settings: 'Settings',
}

export const SCREENS = Object.keys(SCREEN_LABELS) as Screen[]

/** Default screen access per role. Editable in Settings → Roles & permissions. */
export const DEFAULT_PERMISSIONS: Record<Screen, Role[]> = {
  dashboard: ['manager', 'frontdesk', 'accountant'],
  'front-desk': ['manager', 'frontdesk'],
  reservations: ['manager', 'frontdesk'],
  folio: ['manager', 'frontdesk', 'accountant'],
  guests: ['manager', 'frontdesk'],
  housekeeping: ['manager', 'housekeeping_supervisor'],
  maintenance: ['manager', 'frontdesk', 'housekeeping_supervisor'],
  pos: ['manager', 'restaurant'],
  services: ['manager', 'frontdesk'],
  inventory: ['manager', 'storekeeper', 'restaurant'],
  accounting: ['manager', 'accountant'],
  reports: ['manager', 'accountant'],
  rates: ['manager'],
  hr: ['manager'],
  audit: ['manager'],
  settings: ['manager'],
}

export const ROLE_HOME: Record<Role, string> = {
  manager: '/staff/dashboard',
  frontdesk: '/staff/front-desk',
  housekeeping: '/staff/account',
  housekeeping_supervisor: '/staff/housekeeping',
  restaurant: '/staff/pos',
  storekeeper: '/staff/inventory',
  accountant: '/staff/accounting',
}

export const screenOf = (pathname: string): Screen | undefined => {
  const seg = pathname.replace(/^\/staff\/?/, '').split(/[/?#]/)[0]
  return seg && seg in SCREEN_LABELS ? (seg as Screen) : undefined
}

export const SUPERVISOR_TEAMS = ['Housekeeping', 'Maintenance'] as const

export const fixedAccess = (screen: Screen, role: Role) =>
  role === 'manager' || role === 'housekeeping' || screen === 'housekeeping' ||
  (screen === 'maintenance' && role === 'housekeeping_supervisor')

export const canManageHousekeeping = (role: Role) => role === 'manager' || role === 'housekeeping_supervisor'

/** Housekeeping is reserved even when legacy permissions grant wider access. Unknown staff paths (e.g. /staff/account) are open to all staff. */
export function canAccess(permissions: Record<string, Role[]> | undefined, role: Role, pathname: string) {
  const screen = screenOf(pathname)
  if (screen === 'housekeeping') return canManageHousekeeping(role)
  if (screen === 'maintenance' && canManageHousekeeping(role)) return true
  if (role === 'manager') return true
  if (screen && role === 'housekeeping') return false
  if (!screen) return true
  const allowed = permissions?.[screen] ?? DEFAULT_PERMISSIONS[screen]
  return allowed.includes(role)
}

export function homeFor(permissions: Record<string, Role[]> | undefined, role: Role) {
  const home = ROLE_HOME[role]
  if (canAccess(permissions, role, home)) return home
  const first = SCREENS.find((s) => canAccess(permissions, role, `/staff/${s}`) && s !== 'folio')
  return first ? `/staff/${first}` : '/staff/account'
}
