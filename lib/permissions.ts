import type { Role } from './types'

export const ROLE_LABEL: Record<Role, string> = {
  manager: 'Management',
  frontdesk: 'Front office',
  housekeeping: 'Housekeeping',
  restaurant: 'Restaurant & bar',
  storekeeper: 'Stores',
  accountant: 'Accounts',
  maintenance: 'Maintenance',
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
  | 'events'
  | 'channels'
  | 'hr'
  | 'audit'
  | 'settings'

export const SCREEN_LABELS: Record<Screen, string> = {
  dashboard: 'Dashboard',
  'front-desk': 'Front desk',
  reservations: 'Reservations calendar',
  folio: 'Guest bills (folios)',
  guests: 'Guests & companies',
  housekeeping: 'Housekeeping',
  maintenance: 'Maintenance',
  pos: 'Restaurant & bar till',
  services: 'Spa, tours & services',
  inventory: 'Inventory & purchasing',
  accounting: 'Accounting',
  reports: 'Reports',
  rates: 'Rooms & rates',
  events: 'Events & banquets',
  channels: 'Channel manager',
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
  housekeeping: ['manager', 'frontdesk', 'housekeeping'],
  maintenance: ['manager', 'frontdesk', 'housekeeping', 'maintenance'],
  pos: ['manager', 'restaurant'],
  services: ['manager', 'frontdesk'],
  inventory: ['manager', 'storekeeper', 'restaurant'],
  accounting: ['manager', 'accountant'],
  reports: ['manager', 'accountant'],
  rates: ['manager'],
  events: ['manager', 'frontdesk'],
  channels: ['manager'],
  hr: ['manager'],
  audit: ['manager'],
  settings: ['manager'],
}

export const ROLE_HOME: Record<Role, string> = {
  manager: '/staff/dashboard',
  frontdesk: '/staff/front-desk',
  housekeeping: '/staff/housekeeping',
  restaurant: '/staff/pos',
  storekeeper: '/staff/inventory',
  accountant: '/staff/accounting',
  maintenance: '/staff/maintenance',
}

export const screenOf = (pathname: string): Screen | undefined => {
  const seg = pathname.replace(/^\/staff\/?/, '').split('/')[0]
  return seg && seg in SCREEN_LABELS ? (seg as Screen) : undefined
}

/** Managers always have full access. Unknown staff paths (e.g. /staff/account) are open to all staff. */
export function canAccess(permissions: Record<string, Role[]> | undefined, role: Role, pathname: string) {
  if (role === 'manager') return true
  const screen = screenOf(pathname)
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
