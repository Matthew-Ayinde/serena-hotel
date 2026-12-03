'use client'

import {
  ArrowUpRight, BarChart3, BedDouble, CalendarRange, ChevronRight, ConciergeBell, Landmark, LayoutGrid, LogOut, Menu, Network, Package, PartyPopper,
  Radio, ScrollText, Search, Settings, ShieldAlert, Sparkles, Tags, UserCog, Users, UtensilsCrossed, WifiOff, Wrench, X,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Monogram } from '@/components/brand'
import { ThemeToggle } from '@/components/theme'
import { Avatar, Badge, Button, cn } from '@/components/ui'
import { fmtDate, lagosTime } from '@/lib/dates'
import { useCan, useHotelProfile, useLookups, useNow, useToday } from '@/lib/client/hooks'
import { startLiveSync } from '@/lib/client/realtime'
import { useHotel } from '@/lib/client/store'
import { homeFor, ROLE_LABEL } from '@/lib/permissions'

type Item = { href: string; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Operations',
    items: [
      { href: '/staff/dashboard', label: 'Dashboard', icon: LayoutGrid },
      { href: '/staff/front-desk', label: 'Front desk', icon: ConciergeBell },
      { href: '/staff/reservations', label: 'Reservations', icon: CalendarRange },
      { href: '/staff/guests', label: 'Guests', icon: Users },
      { href: '/staff/housekeeping', label: 'Housekeeping', icon: BedDouble },
      { href: '/staff/maintenance', label: 'Maintenance', icon: Wrench },
      { href: '/staff/pos', label: 'Restaurant & bar', icon: UtensilsCrossed },
      { href: '/staff/services', label: 'Spa & services', icon: Sparkles },
    ],
  },
  {
    label: 'Business',
    items: [
      { href: '/staff/inventory', label: 'Inventory', icon: Package },
      { href: '/staff/accounting', label: 'Accounting', icon: Landmark },
      { href: '/staff/reports', label: 'Reports', icon: BarChart3 },
      { href: '/staff/events', label: 'Events & banquets', icon: PartyPopper },
      { href: '/staff/channels', label: 'Channel manager', icon: Network },
    ],
  },
  {
    label: 'Administration',
    items: [
      { href: '/staff/rates', label: 'Rooms & rates', icon: Tags },
      { href: '/staff/hr', label: 'Staff & HR', icon: UserCog },
      { href: '/staff/audit', label: 'Audit log', icon: ScrollText },
      { href: '/staff/settings', label: 'Settings', icon: Settings },
    ],
  },
]

function isActive(pathname: string, href: string) {
  if (pathname === href || pathname.startsWith(`${href}/`)) return true
  return href === '/staff/front-desk' && pathname.startsWith('/staff/folio')
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const can = useCan()
  const hotel = useHotelProfile()
  const user = useHotel((s) => s.user)
  const signOut = useHotel((s) => s.signOut)
  const router = useRouter()
  return (
    <div className="flex h-full flex-col bg-noir text-cream">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <Monogram text={hotel.codePrefix} />
        <div className="min-w-0 leading-tight">
          <div className="truncate font-display text-[19px] font-medium">{hotel.shortName}</div>
          <div className="eyebrow mt-0.5 text-[9px] text-gold/80">Hotel management</div>
        </div>
      </div>
      <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-4" aria-label="Staff">
        {GROUPS.map((g) => {
          const items = g.items.filter((i) => can(i.href))
          if (!items.length) return null
          return (
            <div key={g.label} className="mt-4">
              <div className="mb-1.5 px-2 text-[10px] font-semibold tracking-[0.16em] text-cream/40 uppercase">{g.label}</div>
              {items.map((i) => {
                const active = isActive(pathname, i.href)
                const Icon = i.icon
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    onClick={onNavigate}
                    className={cn('group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13px] transition-colors', active ? 'bg-white/[0.07] font-medium text-white' : 'text-cream/65 hover:bg-white/[0.04] hover:text-cream')}
                  >
                    {active && <span className="absolute top-2 bottom-2 left-0 w-[2px] rounded-full bg-gold" />}
                    <Icon className={cn('size-4', active ? 'text-gold' : 'text-cream/50 group-hover:text-cream/80')} strokeWidth={active ? 2.1 : 1.8} />
                    {i.label}
                  </Link>
                )
              })}
            </div>
          )
        })}
        {(user?.role === 'manager' || user?.role === 'frontdesk') && (
          <div className="mt-4">
            <div className="mb-1.5 px-2 text-[10px] font-semibold tracking-[0.16em] text-cream/40 uppercase">Guest-facing</div>
            <a href="/" target="_blank" rel="noopener" className="flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13px] text-cream/65 hover:bg-white/[0.04] hover:text-cream">
              <ArrowUpRight className="size-4 text-cream/50" />
              Hotel website
            </a>
          </div>
        )}
      </nav>
      {user && (
        <div className="border-t border-white/[0.08] p-3">
          <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5">
            <Link href="/staff/account" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg hover:opacity-90">
              <Avatar initials={user.initials} tone="gold" />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[13px] font-medium text-white">{user.name}</span>
                <span className="block truncate text-[11px] text-cream/50">{user.title}</span>
              </span>
            </Link>
            <button
              type="button"
              title="Sign out"
              aria-label="Sign out"
              onClick={async () => {
                await signOut()
                router.replace('/staff/login')
              }}
              className="rounded-md p-2 text-cream/50 hover:bg-white/[0.06] hover:text-white"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function QuickSearch() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const reservations = useHotel((s) => s.reservations)
  const rooms = useHotel((s) => s.rooms)
  const look = useLookups()
  const router = useRouter()
  const box = useRef<HTMLDivElement>(null)
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    const out: { label: string; sub: string; href: string }[] = []
    for (const room of rooms) {
      if (room.number === t) {
        const occ = reservations.find((r) => r.roomId === room.id && r.status === 'checked_in')
        out.push({ label: `Room ${room.number}`, sub: occ ? `In house · ${look.guestName(occ.guestId)}` : look.typeName(room.typeId), href: occ ? `/staff/folio/${occ.id}` : `/staff/housekeeping?view=rooms` })
      }
    }
    for (const r of reservations) {
      const name = look.guestName(r.guestId)
      if (name.toLowerCase().includes(t) || r.code.toLowerCase().includes(t)) {
        out.push({ label: name, sub: `${r.code} · ${fmtDate(r.checkIn)} – ${fmtDate(r.checkOut)} · ${r.status.replace('_', ' ')}`, href: r.status === 'confirmed' ? `/staff/reservations?open=${r.id}` : `/staff/folio/${r.id}` })
      }
      if (out.length > 8) break
    }
    return out
  }, [q, reservations, rooms, look])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        box.current?.querySelector('input')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div ref={box} className="relative hidden w-full max-w-xs md:block">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Find guest, booking or room"
        aria-label="Quick search"
        className="h-9 w-full rounded-lg border border-line bg-surface/80 pr-12 pl-9 text-[13px] placeholder:text-ink-3 focus:border-gold focus:outline-none focus:ring-3 focus:ring-gold/20"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-line px-1.5 text-[10px] text-ink-3">Ctrl K</kbd>
      {open && results.length > 0 && (
        <div className="absolute top-11 right-0 left-0 z-40 overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
          {results.map((r) => (
            <button
              key={r.href + r.label}
              type="button"
              onMouseDown={() => {
                router.push(r.href)
                setQ('')
                setOpen(false)
              }}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sunken"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">{r.label}</span>
                <span className="block truncate text-xs text-ink-3">{r.sub}</span>
              </span>
              <ChevronRight className="size-3.5 shrink-0 text-ink-3" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const today = useToday()
  const now = useNow(20_000)
  const settings = useHotel((s) => s.settings)
  const online = useHotel((s) => s.online)
  const queue = useHotel((s) => s.queue.length)
  const realtime = useHotel((s) => s.realtime)
  const auditDone = settings?.lastAuditDate === today
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <button type="button" aria-label="Open menu" onClick={onMenu} className="-ml-1.5 rounded-lg p-2 text-ink-2 hover:bg-sunken lg:hidden">
        <Menu className="size-5" />
      </button>
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[13px] font-medium">
          {today && <span className="sm:hidden">{fmtDate(today, 'EEE d MMM')}</span>}
          {today && <span className="hidden sm:inline">{fmtDate(today, 'EEEE d MMMM yyyy')}</span>}
        </div>
        <div className="text-[11px] text-ink-3">
          Business date · <span className="num">{lagosTime(new Date(now))}</span> Lagos
        </div>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <QuickSearch />
        {!online || queue ? (
          <Badge tone="warn" dot>
            <WifiOff className="size-3" />
            {queue ? `Offline · ${queue} waiting` : 'Offline'}
          </Badge>
        ) : (
          <span className="hidden items-center gap-1.5 text-[11px] text-ink-3 sm:inline-flex" title={realtime ? 'Live updates over Ably' : 'Updating every few seconds'}>
            <Radio className="size-3.5 text-ok" />
            Live
          </span>
        )}
        <span className="hidden md:inline-flex">
          <Badge tone={auditDone ? 'ok' : 'neutral'} dot>
            Night audit {auditDone ? 'closed' : 'open'}
          </Badge>
        </span>
        <ThemeToggle className="text-ink" />
      </div>
    </header>
  )
}

function NotAllowed() {
  const user = useHotel((s) => s.user)!
  const perms = useHotel((s) => s.settings?.permissions)
  return (
    <div className="mx-auto mt-16 max-w-md rounded-card border border-line bg-surface p-8 text-center">
      <ShieldAlert className="mx-auto size-8 text-gold-ink" />
      <h1 className="mt-3 text-[15px] font-semibold">Not available for your role</h1>
      <p className="mt-1.5 text-[13px] text-ink-2">{ROLE_LABEL[user.role]} staff don&apos;t have access to this screen. Access is set per role by the general manager.</p>
      <Link href={homeFor(perms, user.role)} className="mt-5 inline-block">
        <Button variant="primary">Go to my workspace</Button>
      </Link>
    </div>
  )
}

function Splash({ text = 'Loading the hotel' }: { text?: string }) {
  const hotel = useHotelProfile()
  return (
    <div className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-noir text-cream">
      <Monogram text={hotel.codePrefix} className="size-12 text-xl" />
      <div className="mt-4 font-display text-2xl">{hotel.name}</div>
      <div className="eyebrow animate-pulse-soft mt-2 text-gold/80">{text}</div>
    </div>
  )
}

export function StaffShell({ children }: { children: ReactNode }) {
  const status = useHotel((s) => s.status)
  const error = useHotel((s) => s.error)
  const user = useHotel((s) => s.user)
  const load = useHotel((s) => s.load)
  const idle = useHotel((s) => s.settings?.security.idleMinutes ?? 30)
  const signOut = useHotel((s) => s.signOut)
  const pathname = usePathname()
  const router = useRouter()
  const can = useCan()
  const [drawer, setDrawer] = useState(false)

  useEffect(() => {
    if (useHotel.getState().status === 'idle') load()
  }, [load])

  useEffect(() => {
    if (status === 'signed-out') router.replace(`/staff/login?next=${encodeURIComponent(pathname)}`)
  }, [status, router, pathname])

  useEffect(() => {
    if (status !== 'ready') return
    return startLiveSync()
  }, [status])

  useEffect(() => {
    if (user?.mustChangePassword && !pathname.startsWith('/staff/account')) router.replace('/staff/account?force=1')
  }, [user, pathname, router])

  useEffect(() => setDrawer(false), [pathname])

  // Idle sign-out on shared machines.
  useEffect(() => {
    if (status !== 'ready') return
    let last = Date.now()
    const bump = () => (last = Date.now())
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const t = setInterval(async () => {
      if (Date.now() - last > idle * 60_000) {
        await signOut()
        router.replace(`/staff/login?idle=1&next=${encodeURIComponent(location.pathname)}`)
      }
    }, 30_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump))
      clearInterval(t)
    }
  }, [status, idle, signOut, router])

  if (status === 'error')
    return (
      <div className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <WifiOff className="size-8 text-ink-3" />
        <div className="max-w-sm text-[13px] text-ink-2">{error}</div>
        <Button variant="primary" onClick={() => load()}>
          Try again
        </Button>
      </div>
    )
  if (status !== 'ready' || !user) return <Splash />

  return (
    <div className="flex min-h-dvh flex-1">
      <aside className="no-print sticky top-0 hidden h-dvh w-[248px] shrink-0 lg:block">
        <Sidebar />
      </aside>
      {drawer && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} aria-hidden />
          <div className="animate-slide-in absolute inset-y-0 left-0 w-[280px] max-w-[85vw]">
            <Sidebar onNavigate={() => setDrawer(false)} />
            <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="absolute top-4 right-3 rounded-md p-1.5 text-cream/70 hover:text-white">
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawer(true)} />
        <main className="w-full flex-1 px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">{can(pathname) ? children : <NotAllowed />}</main>
      </div>
    </div>
  )
}

