import {
  BarChart3, BedDouble, CalendarRange, ConciergeBell, Landmark, LayoutGrid, LifeBuoy, Network, Package, PartyPopper, Receipt, ScrollText, Settings, Sparkles,
  Tags, UserCog, UserRound, Users, UtensilsCrossed, Wrench,
} from 'lucide-react'
import type { IconType } from '@/components/ui'

export type NavItem = { href: string; label: string; icon: IconType; keywords?: string }

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Operations',
    items: [
      { href: '/staff/dashboard', label: 'Dashboard', icon: LayoutGrid, keywords: 'home overview today' },
      { href: '/staff/front-desk', label: 'Front desk', icon: ConciergeBell, keywords: 'arrivals departures check in out' },
      { href: '/staff/reservations', label: 'Reservations', icon: CalendarRange, keywords: 'bookings calendar' },
      { href: '/staff/guests', label: 'Guests', icon: Users, keywords: 'profiles crm' },
      { href: '/staff/housekeeping', label: 'Housekeeping', icon: BedDouble, keywords: 'rooms cleaning tasks' },
      { href: '/staff/maintenance', label: 'Maintenance', icon: Wrench, keywords: 'faults engineering ooo' },
      { href: '/staff/pos', label: 'Restaurant & bar', icon: UtensilsCrossed, keywords: 'pos tickets food beverage' },
      { href: '/staff/services', label: 'Spa & services', icon: Sparkles, keywords: 'spa gym laundry transport' },
    ],
  },
  {
    label: 'Business',
    items: [
      { href: '/staff/inventory', label: 'Inventory', icon: Package, keywords: 'stock purchase orders' },
      { href: '/staff/accounting', label: 'Accounting', icon: Landmark, keywords: 'ledger expenses cashier' },
      { href: '/staff/reports', label: 'Reports', icon: BarChart3, keywords: 'analytics revenue occupancy' },
      { href: '/staff/events', label: 'Events & banquets', icon: PartyPopper, keywords: 'halls weddings conferences' },
      { href: '/staff/channels', label: 'Channel manager', icon: Network, keywords: 'ota booking.com expedia' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { href: '/staff/rates', label: 'Rooms & rates', icon: Tags, keywords: 'pricing seasons promos' },
      { href: '/staff/hr', label: 'Staff & HR', icon: UserCog, keywords: 'roster leave payroll' },
      { href: '/staff/audit', label: 'Audit log', icon: ScrollText, keywords: 'history activity' },
      { href: '/staff/settings', label: 'Settings', icon: Settings, keywords: 'permissions taxes security' },
    ],
  },
]

const EXTRA: { prefix: string; group: string; item: NavItem }[] = [
  { prefix: '/staff/folio', group: 'Front desk', item: { href: '/staff/front-desk', label: 'Guest folio', icon: Receipt } },
  { prefix: '/staff/account', group: 'You', item: { href: '/staff/account', label: 'My account', icon: UserRound } },
  { prefix: '/staff/help', group: 'You', item: { href: '/staff/help', label: 'Help & guides', icon: LifeBuoy } },
]

export function isActive(pathname: string, href: string) {
  if (pathname === href || pathname.startsWith(`${href}/`)) return true
  return href === '/staff/front-desk' && pathname.startsWith('/staff/folio')
}

/** The group and item a path belongs to, for the breadcrumb and the page-header icon. */
export function navFor(pathname: string): { group: string; item: NavItem } | null {
  for (const x of EXTRA) if (pathname.startsWith(x.prefix)) return { group: x.group, item: x.item }
  for (const g of NAV_GROUPS) for (const item of g.items) if (isActive(pathname, item.href)) return { group: g.label, item }
  return null
}
