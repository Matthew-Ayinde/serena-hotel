'use client'

import {
  ArrowUpRight, BedDouble, CalendarDays, ChevronRight, CircleHelp, CornerDownLeft, LifeBuoy, LogOut, Menu, MoonStar, PanelLeftClose, PanelLeftOpen, Search,
  ShieldAlert, WifiOff, X,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Monogram } from '@/components/brand'
import { ThemeToggle } from '@/components/theme'
import { ActionButton, Avatar, Button, PageIconContext, cn, type IconType } from '@/components/ui'
import { businessDateAt, fmtDate, lagosTime } from '@/lib/dates'
import { useCan, useFrontDeskLists, useHotelProfile, useLookups, useNow, useToday } from '@/lib/client/hooks'
import { startLiveSync } from '@/lib/client/realtime'
import { useHotel } from '@/lib/client/store'
import { homeFor, ROLE_LABEL } from '@/lib/permissions'
import { searchHelp } from '@/lib/help'
import { guideIcon } from './help/help-kit'
import { HelpProvider, helpHref, useHelp } from './help/help-panel'
import { DepartureReminders } from './departure-reminders'
import { DayClose, OfflineReview } from './day-close'
import { NAV_GROUPS, isActive, navFor } from './nav'

const NAV_KEY = 'sh-nav-collapsed'

/** Live counts shown beside nav items, so the sidebar doubles as a to-do list. */
function useNavCounts() {
  const lists = useFrontDeskLists()
  const rooms = useHotel((s) => s.rooms)
  const maintenance = useHotel((s) => s.maintenance)
  const requests = useHotel((s) => s.requests)
  return useMemo(() => {
    const dirty = rooms.filter((r) => r.hk === 'dirty').length
    const faults = maintenance.filter((m) => m.status !== 'resolved').length
    const open = requests.filter((r) => r.status !== 'resolved').length
    return {
      '/staff/front-desk': lists.arrivalsPending + lists.departuresPending + open,
      '/staff/housekeeping': dirty,
      '/staff/maintenance': faults,
    } as Record<string, number>
  }, [lists, rooms, maintenance, requests])
}

function Sidebar({ collapsed, onToggle, onNavigate, onSearch }: { collapsed?: boolean; onToggle?: () => void; onNavigate?: () => void; onSearch: () => void }) {
  const pathname = usePathname()
  const can = useCan()
  const hotel = useHotelProfile()
  const user = useHotel((s) => s.user)
  const signOut = useHotel((s) => s.signOut)
  const router = useRouter()
  const counts = useNavCounts()
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex items-center gap-3 pt-5 pb-4', collapsed ? 'justify-center px-2' : 'px-5')}>
        <Monogram className="size-10 rounded-[10px] shadow-[0_6px_16px_-6px_rgba(122,92,0,0.45)]" />
        {!collapsed && (
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-display text-[19px] font-medium">{hotel.shortName}</div>
            <div className="mt-0.5 text-[10px] font-semibold tracking-[0.2em] text-gold-ink uppercase">Operations</div>
          </div>
        )}
        {onToggle && !collapsed && (
          <button type="button" onClick={onToggle} aria-label="Collapse sidebar" title="Collapse sidebar" className="rounded-lg p-1.5 text-ink-3 transition-colors hover:bg-ink/[0.05] hover:text-ink">
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      <div className={cn('pb-2', collapsed ? 'px-2.5' : 'px-3')}>
        <button
          type="button"
          onClick={onSearch}
          data-tour="search"
          title="Search (Ctrl K)"
          className={cn('flex h-9 w-full items-center gap-2.5 rounded-[10px] bg-surface text-[13px] text-ink-3 shadow-raised transition-colors hover:text-ink', collapsed ? 'justify-center' : 'px-3')}
        >
          <Search className="size-4 shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Search or jump to…</span>
              <kbd className="rounded-md border border-line px-1.5 font-mono text-[10px] text-ink-3">⌘K</kbd>
            </>
          )}
        </button>
      </div>

      <nav data-tour="nav" className={cn('scroll-thin flex-1 overflow-y-auto pb-4', collapsed ? 'px-2.5' : 'px-3')} aria-label="Staff">
        {NAV_GROUPS.map((g) => {
          const items = g.items.filter((i) => can(i.href))
          if (!items.length) return null
          return (
            <div key={g.label} className="mt-4">
              {collapsed ? <div className="mx-auto mb-2 h-px w-6 bg-line-strong" /> : <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">{g.label}</div>}
              <div className="space-y-0.5">
                {items.map((i) => {
                  const active = isActive(pathname, i.href)
                  const Icon = i.icon
                  const count = counts[i.href]
                  return (
                    <Link
                      key={i.href}
                      href={i.href}
                      onClick={onNavigate}
                      title={collapsed ? i.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group relative flex h-9 items-center gap-3 rounded-[10px] text-[13px] transition-[background-color,color,box-shadow]',
                        collapsed ? 'justify-center' : 'px-2.5',
                        active ? 'bg-surface font-semibold text-ink shadow-raised' : 'text-ink-2 hover:bg-ink/[0.04] hover:text-ink',
                      )}
                    >
                      <Icon className={cn('size-[17px] shrink-0 transition-colors', active ? 'text-gold-ink' : 'text-ink-3 group-hover:text-ink-2')} strokeWidth={active ? 2.1 : 1.8} />
                      {!collapsed && <span className="min-w-0 flex-1 truncate">{i.label}</span>}
                      {!collapsed && !!count && <span className={cn('num rounded-full px-1.5 text-[10.5px] leading-[18px] font-semibold', active ? 'bg-gold text-on-gold' : 'bg-ink/[0.06] text-ink-2')}>{count}</span>}
                      {collapsed && !!count && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-gold" />}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
        <div className="mt-4">
          {collapsed ? <div className="mx-auto mb-2 h-px w-6 bg-line-strong" /> : <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">Support</div>}
          <Link
            href="/staff/help"
            onClick={onNavigate}
            title={collapsed ? 'Help & guides' : undefined}
            aria-current={isActive(pathname, '/staff/help') ? 'page' : undefined}
            className={cn(
              'group flex h-9 items-center gap-3 rounded-[10px] text-[13px] transition-[background-color,color,box-shadow]',
              collapsed ? 'justify-center' : 'px-2.5',
              isActive(pathname, '/staff/help') ? 'bg-surface font-semibold text-ink shadow-raised' : 'text-ink-2 hover:bg-ink/[0.04] hover:text-ink',
            )}
          >
            <LifeBuoy className={cn('size-[17px] shrink-0', isActive(pathname, '/staff/help') ? 'text-gold-ink' : 'text-ink-3 group-hover:text-ink-2')} strokeWidth={1.8} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">Help & guides</span>}
            {!collapsed && <kbd className="rounded-md border border-line px-1.5 font-mono text-[10px] text-ink-3">?</kbd>}
          </Link>
        </div>
        {(user?.role === 'manager' || user?.role === 'frontdesk') && !collapsed && (
          <a href="/" target="_blank" rel="noopener" className="mt-4 flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-[13px] text-ink-3 hover:bg-ink/[0.04] hover:text-ink">
            <ArrowUpRight className="size-[17px]" strokeWidth={1.8} />
            Hotel website
          </a>
        )}
      </nav>

      {user && (
        <div className={cn('border-t border-line p-2.5', collapsed && 'flex flex-col items-center gap-1')}>
          {collapsed ? (
            <>
              {onToggle && (
                <button type="button" onClick={onToggle} aria-label="Expand sidebar" title="Expand sidebar" className="rounded-lg p-2 text-ink-3 hover:bg-ink/[0.05] hover:text-ink">
                  <PanelLeftOpen className="size-4" />
                </button>
              )}
              <ThemeToggle className="text-ink-2" />
              <ActionButton
                type="button"
                title="Sign out"
                aria-label="Sign out"
                onClick={async () => {
                  await signOut()
                  router.replace('/staff/login')
                }}
                className="inline-flex size-9 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <LogOut className="size-4" />
              </ActionButton>
              <Link href="/staff/account" title={user.name} data-tour="account" className="p-1">
                <Avatar initials={user.initials} tone="gold" />
              </Link>
            </>
          ) : (
            <div className="flex items-center gap-1">
              <Link href="/staff/account" onClick={onNavigate} data-tour="account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] p-1.5 transition-colors hover:bg-ink/[0.04]">
                <Avatar initials={user.initials} tone="gold" />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[13px] font-semibold">{user.name}</span>
                  <span className="block truncate text-[11px] text-ink-3">{ROLE_LABEL[user.role]}</span>
                </span>
              </Link>
              <ThemeToggle className="text-ink-2" />
              <ActionButton
                type="button"
                title="Sign out"
                aria-label="Sign out"
                onClick={async () => {
                  await signOut()
                  router.replace('/staff/login')
                }}
                className="inline-flex size-9 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <LogOut className="size-4" />
              </ActionButton>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ── Command palette ──────────────────────────────────────────────────────── */

type Hit = { key: string; label: string; sub: string; href: string; icon: IconType; section: string }

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const reservations = useHotel((s) => s.reservations)
  const rooms = useHotel((s) => s.rooms)
  const look = useLookups()
  const can = useCan()
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setQ('')
    setIndex(0)
    const t = setTimeout(() => input.current?.focus(), 10)
    return () => clearTimeout(t)
  }, [open])

  const hits = useMemo(() => {
    const t = q.trim().toLowerCase()
    const out: Hit[] = []
    for (const g of NAV_GROUPS)
      for (const i of g.items) {
        if (!can(i.href)) continue
        if (!t || i.label.toLowerCase().includes(t) || i.keywords?.includes(t)) out.push({ key: i.href, label: i.label, sub: g.label, href: i.href, icon: i.icon, section: 'Go to' })
      }
    if (!t || 'help guides how tutorial'.includes(t) || t.startsWith('how')) out.push({ key: 'help', label: 'Help & guides', sub: 'Support', href: '/staff/help', icon: LifeBuoy, section: 'Go to' })
    if (t.length >= 2) {
      for (const room of rooms) {
        if (!room.number.startsWith(t) || (!can('/staff/housekeeping') && !can('/staff/front-desk') && !can('/staff/folio'))) continue
        const occ = reservations.find((r) => r.roomId === room.id && r.status === 'checked_in')
        out.push({ key: `room-${room.id}`, label: `Room ${room.number}`, sub: occ ? `In house · ${look.guestName(occ.guestId)}` : `${look.typeName(room.typeId)} · floor ${room.floor}`, href: can('/staff/housekeeping') ? '/staff/housekeeping?view=rooms' : occ && can('/staff/folio') ? `/staff/folio/${occ.id}` : '/staff/front-desk?tab=rooms', icon: BedDouble, section: 'Rooms' })
        if (out.length > 14) break
      }
      let n = 0
      for (const r of reservations) {
        if (!can(r.status === 'confirmed' ? '/staff/reservations' : '/staff/folio')) continue
        const name = look.guestName(r.guestId)
        if (name.toLowerCase().includes(t) || r.code.toLowerCase().includes(t)) {
          out.push({ key: `res-${r.id}`, label: name, sub: `${r.code} · ${fmtDate(r.checkIn)} – ${fmtDate(r.checkOut)} · ${r.status.replace('_', ' ')}`, href: r.status === 'confirmed' ? `/staff/reservations?open=${r.id}` : `/staff/folio/${r.id}`, icon: CalendarDays, section: 'Guests & bookings' })
          if (++n >= 8) break
        }
      }
      if (t.length >= 3)
        for (const h of searchHelp(t, 4))
          out.push({ key: `help-${h.kind}-${h.guide}-${h.task ?? h.title}`, label: h.title, sub: h.kind === 'task' ? `How to · ${h.sub}` : h.sub, href: helpHref(h), icon: h.kind === 'task' || h.kind === 'guide' ? guideIcon(h.guide ?? 'basics') : CircleHelp, section: 'Help' })
    }
    return out
  }, [q, reservations, rooms, look, can])

  useEffect(() => setIndex(0), [q])
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [index])

  if (!open) return null
  const go = (h: Hit | undefined) => {
    if (!h) return
    router.push(h.href)
    onClose()
  }
  let lastSection = ''
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal aria-label="Search">
      <div className="absolute inset-0 bg-noir/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div className="animate-palette relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-ink-3" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.min(i + 1, hits.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(i - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                go(hits[index])
              } else if (e.key === 'Escape') onClose()
            }}
            placeholder="Search guests, bookings, rooms, screens or help"
            aria-label="Search"
            className="h-13 flex-1 bg-transparent text-[14px] placeholder:text-ink-3 focus:outline-none"
          />
          <kbd className="rounded-md border border-line px-1.5 font-mono text-[10px] text-ink-3">Esc</kbd>
        </div>
        <div ref={list} className="scroll-thin max-h-[52vh] overflow-y-auto p-2">
          {hits.length === 0 && <div className="px-3 py-10 text-center text-[13px] text-ink-3">Nothing matches “{q}”.</div>}
          {hits.map((h, i) => {
            const header = h.section !== lastSection ? (lastSection = h.section) : null
            const Icon = h.icon
            return (
              <div key={h.key}>
                {header && <div className="px-3 pt-2.5 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">{header}</div>}
                <button
                  type="button"
                  data-i={i}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => go(h)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors', i === index ? 'bg-sunken' : '')}
                >
                  <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-lg', i === index ? 'bg-gold-soft text-gold-ink' : 'bg-sunken text-ink-3')}>
                    <Icon className="size-4" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{h.label}</span>
                    <span className="block truncate text-xs text-ink-3">{h.sub}</span>
                  </span>
                  {i === index ? <CornerDownLeft className="size-3.5 shrink-0 text-ink-3" /> : <ChevronRight className="size-3.5 shrink-0 text-ink-3/60" />}
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-sunken/60 px-4 py-2 text-[11px] text-ink-3">
          <span><kbd className="font-mono">↑↓</kbd> to move</span>
          <span><kbd className="font-mono">↵</kbd> to open</span>
          <span className="ml-auto">Rooms need 2+ digits</span>
        </div>
      </div>
    </div>
  )
}

/* ── Top bar ──────────────────────────────────────────────────────────────── */

function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const pathname = usePathname()
  const { openHelp } = useHelp()
  const today = useToday()
  const now = useNow(20_000) + useHotel(s => s.clockOffset)
  const online = useHotel((s) => s.online)
  const queue = useHotel((s) => s.queue.length)
  const realtime = useHotel((s) => s.realtime)
  const here = navFor(pathname)
  const Icon = here?.item.icon
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line/70 bg-canvas/80 px-4 backdrop-blur-xl sm:px-6 lg:rounded-t-[18px] lg:px-8">
      <button type="button" aria-label="Open menu" data-tour="menu" onClick={onMenu} className="-ml-1.5 rounded-lg p-2 text-ink-2 hover:bg-sunken lg:hidden">
        <Menu className="size-5" />
      </button>
      {here && (
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
          <span className="hidden text-ink-3 sm:inline">{here.group}</span>
          <ChevronRight className="hidden size-3.5 text-ink-3/60 sm:inline" />
          {Icon && <Icon className="size-4 shrink-0 text-gold-ink" strokeWidth={1.9} />}
          <span className="truncate font-semibold">{here.item.label}</span>
        </nav>
      )}
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <button type="button" onClick={onSearch} aria-label="Search" data-tour="search" className="rounded-lg p-2 text-ink-2 hover:bg-sunken lg:hidden">
          <Search className="size-[18px]" />
        </button>
        {!online || queue ? (
          <span data-tour="status" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-warn-soft px-2.5 text-[11.5px] font-medium text-warn">
            <WifiOff className="size-3.5" />
            {queue ? `Offline · ${queue} waiting` : 'Offline'}
          </span>
        ) : (
          <span data-tour="status" className="hidden h-7 items-center gap-2 rounded-full px-2.5 text-[11.5px] font-medium text-ink-2 ring-1 ring-line ring-inset sm:inline-flex" title={realtime ? 'Live updates over Ably' : 'Updating every few seconds'}>
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-50" />
              <span className="relative inline-flex size-2 rounded-full bg-ok" />
            </span>
            Live
          </span>
        )}
        <span data-tour="date" className="hidden h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium ring-1 ring-line ring-inset md:inline-flex">
          <CalendarDays className="size-3.5 text-ink-3" />
          {today && fmtDate(today, 'EEE d MMM')}
          <span className="text-ink-3">·</span>
          <span className="num text-ink-2">{lagosTime(new Date(now))}</span>
        </span>
        <span className="hidden h-7 items-center gap-1.5 rounded-full bg-ok-soft px-2.5 text-[11.5px] font-medium text-ok xl:inline-flex">
          <MoonStar className="size-3.5" />
          Day open · audit from 5 a.m.
        </span>
        <button
          type="button"
          onClick={() => openHelp()}
          data-tour="help"
          aria-label="Help for this screen"
          title="Help for this screen (?)"
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gold-soft px-2.5 text-[12px] font-semibold text-gold-ink ring-1 ring-gold-line ring-inset transition-colors hover:bg-gold-line/60"
        >
          <CircleHelp className="size-4" />
          <span className="hidden sm:inline">Help</span>
        </button>
        <ThemeToggle className="text-ink-2 lg:hidden" />
      </div>
    </header>
  )
}

function NotAllowed() {
  const user = useHotel((s) => s.user)!
  const perms = useHotel((s) => s.settings?.permissions)
  return (
    <div className="mx-auto mt-16 max-w-md rounded-card border border-line bg-surface p-8 text-center shadow-card">
      <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-gold-soft text-gold-ink">
        <ShieldAlert className="size-6" />
      </span>
      <h1 className="mt-4 font-display text-2xl font-medium">Not available for your role</h1>
      <p className="mt-2 text-[13px] text-ink-2">{ROLE_LABEL[user.role]} staff don&apos;t have access to this screen. Access depends on your system role.</p>
      <Link href={homeFor(perms, user.role)} className="mt-6 inline-block">
        <Button variant="primary">Go to my workspace</Button>
      </Link>
    </div>
  )
}

function Splash({ text = 'Loading' }: { text?: string }) {
  const hotel = useHotelProfile()
  return (
    <div className="grain flex min-h-dvh flex-1 flex-col items-center justify-center bg-noir text-cream">
      <Monogram className="size-16 rounded-2xl shadow-[0_10px_30px_-10px_rgba(239,186,10,0.45)]" />
      <div className="mt-5 font-display text-[26px] font-medium">{hotel.name}</div>
      <div className="gold-hairline mt-4 w-24 opacity-60" />
      <div className="eyebrow animate-pulse-soft mt-4 text-[10px] text-gold/80">{text}</div>
    </div>
  )
}

function useBusinessDateTarget() {
  const offset = useHotel(s => s.clockOffset)
  const [date, setDate] = useState(() => businessDateAt(new Date(Date.now() + offset)))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = () => {
      clearTimeout(timer)
      const now = new Date(Date.now() + offset)
      const current = businessDateAt(now)
      setDate(current)
      const cutoff = Date.parse(current + 'T05:00:00+01:00') + 86_400_000
      timer = setTimeout(refresh, Math.max(1, cutoff - now.getTime()))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [offset])
  return date
}

export function StaffShell({ children }: { children: ReactNode }) {
  const status = useHotel((s) => s.status)
  const businessDate = useToday()
  const target = useBusinessDateTarget()
  const error = useHotel((s) => s.error)
  const user = useHotel((s) => s.user)
  const load = useHotel((s) => s.load)
  const idle = useHotel((s) => s.settings?.security.idleMinutes ?? 30)
  const signOut = useHotel((s) => s.signOut)
  const pathname = usePathname()
  const router = useRouter()
  const can = useCan()
  const [drawer, setDrawer] = useState(false)
  const [palette, setPalette] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(NAV_KEY) === '1')
    } catch {}
  }, [])
  const toggleNav = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(NAV_KEY, c ? '0' : '1')
      } catch {}
      return !c
    })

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

  useEffect(() => {
    setDrawer(false)
    setPalette(false)
  }, [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
      <div className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-4 bg-frame p-6 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface text-ink-3 shadow-raised">
          <WifiOff className="size-6" />
        </span>
        <div className="max-w-sm text-[13px] text-ink-2">{error}</div>
        <Button variant="primary" onClick={() => load()}>
          Try again
        </Button>
      </div>
    )
  if (status !== 'ready' || !user) return <Splash />
  if (!user.mustChangePassword && businessDate < target) return <DayClose key={businessDate} target={target} />

  const here = navFor(pathname)
  return (
    <PageIconContext.Provider value={here?.item.icon ?? null}>
      <HelpProvider>
        <div className="flex min-h-dvh flex-1 bg-frame">
          <aside className={cn('no-print sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-200 lg:block', collapsed ? 'w-[68px]' : 'w-[252px]')}>
            <Sidebar collapsed={collapsed} onToggle={toggleNav} onSearch={() => setPalette(true)} />
          </aside>
          {drawer && (
            <div className="no-print fixed inset-0 z-50 lg:hidden">
              <div className="absolute inset-0 bg-noir/40 backdrop-blur-[2px]" onClick={() => setDrawer(false)} aria-hidden />
              <div className="animate-slide-in absolute inset-y-0 left-0 w-[284px] max-w-[85vw] bg-frame shadow-pop">
                <Sidebar onNavigate={() => setDrawer(false)} onSearch={() => setPalette(true)} />
                <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="absolute top-5 right-3 rounded-md p-1.5 text-ink-3 hover:text-ink">
                  <X className="size-5" />
                </button>
              </div>
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col lg:py-2 lg:pr-2">
            <div className="flex min-h-full flex-1 flex-col bg-canvas lg:rounded-[18px] lg:shadow-sheet">
              <Topbar onMenu={() => setDrawer(true)} onSearch={() => setPalette(true)} />
              {!user.mustChangePassword && (user.role === 'manager' || user.role === 'frontdesk') && can('/staff/front-desk') && <DepartureReminders />}
              <OfflineReview target={target} />
              <main className="w-full flex-1 px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">{can(pathname) ? children : <NotAllowed />}</main>
            </div>
          </div>
        </div>
        <CommandPalette open={palette} onClose={() => setPalette(false)} />
      </HelpProvider>
    </PageIconContext.Provider>
  )
}
