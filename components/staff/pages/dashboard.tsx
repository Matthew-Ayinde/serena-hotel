'use client'

import {
  ArrowRight, ArrowUpRight, Banknote, BarChart3, BedDouble, BellRing, Building2, CalendarClock, ConciergeBell, Crown, History, KeyRound, LogIn, LogOut,
  MessageSquareQuote, MoonStar, Receipt, Star, TriangleAlert, Users, Wrench,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Avatar, Badge, Button, Callout, IconTile, Panel, Segmented, Skeleton, cn, type IconType, type Tone } from '@/components/ui'
import { occupiedOn, sellableCount } from '@/lib/availability'
import { fmtDate, fmtTime, lagosHour, shift, todayISO } from '@/lib/dates'
import { naira, nairaCompact, pct, plural } from '@/lib/format'
import { ROOM_STATE_META, ROOM_STATES, isReady, occupants, roomState, type RoomState } from '@/lib/rooms'
import type { AuditEntry, DailyStat, Survey } from '@/lib/types'
import { useBalances, useCan, useFrontDeskLists, useHotelProfile, useLookups, useQuery, useSortedRooms, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { VipMark } from '@/components/staff/status'
import { Meter, Ring, Sparkline } from '@/components/staff/viz'

const RevenueChart = dynamic(() => import('@/components/staff/charts').then((m) => m.RevenueChart), { ssr: false, loading: () => <Skeleton className="h-[300px]" /> })

/* Room-map swatches, one per room state. */
const SWATCH: Record<RoomState, string> = {
  vacant_clean: 'bg-ok-soft text-ok ring-1 ring-inset ring-ok/30',
  inspected: 'bg-gold-soft text-gold-ink ring-1 ring-inset ring-gold/50',
  vacant_dirty: 'bg-warn-soft text-warn ring-1 ring-inset ring-warn/35',
  occupied: 'bg-info text-canvas',
  occupied_dirty: 'bg-info/45 text-ink ring-1 ring-inset ring-info/50',
  ooo: 'hatch bg-danger-soft text-danger ring-1 ring-inset ring-danger/40',
}

const SEVERITY: { tone: Tone; label: string }[] = [
  { tone: 'danger', label: 'Urgent' },
  { tone: 'warn', label: 'Today' },
  { tone: 'gold', label: 'VIP & set-up' },
  { tone: 'neutral', label: 'Operations' },
]

type Attention = { tone: Tone; icon: IconType; text: string; href?: string }

export default function Dashboard() {
  const user = useUser()!
  const needsTeam = useHotel((s) => !s.staff.some((person) => person.active && person.id !== user.id))
  const hotel = useHotelProfile()
  const today = useToday()
  const can = useCan()
  const reservations = useHotel((s) => s.reservations)
  const charges = useHotel((s) => s.charges)
  const maintenance = useHotel((s) => s.maintenance)
  const requests = useHotel((s) => s.requests)
  const rooms = useSortedRooms()
  const look = useLookups()
  const balance = useBalances()
  const lists = useFrontDeskLists()
  const [audit, setAudit] = useState(false)
  const reports = useQuery<{ stats: DailyStat[] }>({ type: 'reports', days: 60 })
  const activity = useQuery<{ entries: AuditEntry[] }>(can('/staff/audit') ? { type: 'audit', limit: 6 } : null)
  const misc = useQuery<{ surveys: Survey[] }>({ type: 'misc' })
  const isManager = user.role === 'manager'

  /* ── Tonight ── */
  const sellable = sellableCount(rooms)
  const soldTonight = occupiedOn(reservations, today)
  const occ = sellable ? soldTonight / sellable : 0
  const stats = reports.data?.stats ?? []
  const lastWeek = stats.find((s) => s.date === shift(today, -7))
  const delta = lastWeek && lastWeek.roomsAvailable ? Math.round((occ - lastWeek.roomsSold / lastWeek.roomsAvailable) * 100) : null
  const tonight = reservations.filter((r) => (r.status === 'confirmed' || r.status === 'checked_in') && r.checkIn <= today && r.checkOut > today)
  const adr = tonight.length ? tonight.reduce((s, r) => s + r.rate, 0) / tonight.length : 0
  const revpar = sellable ? (adr * tonight.length) / sellable : 0
  const todays = charges.filter((c) => c.date === today && !c.void)
  const posted = todays.reduce((s, c) => s + c.amount, 0)
  const arrived = lists.arrivals.filter((r) => r.status === 'checked_in').length
  const out = lists.departures.filter((r) => r.status === 'checked_out').length
  const guestsInHouse = lists.inHouse.reduce((s, r) => s + r.adults + r.children, 0)
  const vipArrivals = lists.arrivals.filter((r) => look.guest(r.guestId)?.vip).length

  /* ── 30-day trends (and the 30 days before, for comparison) ── */
  const last30 = stats.slice(-30)
  const prev30 = stats.slice(-60, -30)
  const total = (s: DailyStat) => s.roomRevenue + s.fnbRevenue + s.otherRevenue
  const total30 = last30.reduce((s, d) => s + total(d), 0)
  const totalPrev = prev30.reduce((s, d) => s + total(d), 0)
  const revDelta = prev30.length >= 28 && totalPrev ? (total30 - totalPrev) / totalPrev : null
  const series = last30.map((s) => ({ date: s.date, rooms: s.roomRevenue, fnb: s.fnbRevenue, other: s.otherRevenue }))
  const split = { rooms: last30.reduce((s, d) => s + d.roomRevenue, 0), fnb: last30.reduce((s, d) => s + d.fnbRevenue, 0), other: last30.reduce((s, d) => s + d.otherRevenue, 0) }

  /* ── Rooms ── */
  const occMap = useMemo(() => occupants(reservations), [reservations])
  const counts = useMemo(() => {
    const c = Object.fromEntries(ROOM_STATES.map((s) => [s, 0])) as Record<RoomState, number>
    for (const r of rooms) c[roomState(r, occMap.get(r.id))]++
    return c
  }, [rooms, occMap])

  /* ── Guest sentiment ── */
  const surveys = misc.data?.surveys ?? []
  const avg = (k: 'overall' | 'cleanliness' | 'service' | 'food') => (surveys.length ? surveys.reduce((s, x) => s + x[k], 0) / surveys.length : 0)
  const quote = [...surveys].sort((a, b) => b.at.localeCompare(a.at)).find((s) => s.comment)

  /* ── Needs attention ── */
  const attention = useMemo(() => {
    const items: Attention[] = []
    if (isManager && !user.hasPin) items.push({ tone: 'gold', icon: KeyRound, text: 'Set your personal approval PIN so front-desk staff can get voids and discounts approved', href: '/staff/account' })
    for (const r of lists.departures) {
      if (r.status !== 'checked_in') continue
      const b = balance(r.id).balance
      if (b > 0) items.push({ tone: 'danger', icon: Receipt, text: `${look.guestName(r.guestId)} (Room ${look.roomNo(r.roomId)}) departs ${r.checkOut < today ? 'overdue' : 'today'} owing ${naira(b)}`, href: `/staff/folio/${r.id}` })
    }
    for (const r of lists.arrivals.filter((x) => x.status === 'confirmed')) {
      const g = look.guest(r.guestId)
      const room = look.room(r.roomId)
      if (g?.vip) items.push({ tone: 'gold', icon: Crown, text: `VIP arrival: ${g.firstName} ${g.lastName}, ETA ${r.eta ?? '—'}${room ? ` · Room ${room.number} ${isReady(room) ? 'ready' : 'not ready'}` : ''}`, href: '/staff/front-desk' })
      if (!room) items.push({ tone: 'warn', icon: BedDouble, text: `${look.guestName(r.guestId)} arrives today with no room assigned`, href: '/staff/reservations' })
      else if (!isReady(room)) items.push({ tone: 'warn', icon: BedDouble, text: `Room ${room.number} not ready for ${look.guestName(r.guestId)} (ETA ${r.eta ?? '—'})`, href: '/staff/housekeeping' })
    }
    for (const r of lists.lateArrivals) items.push({ tone: 'warn', icon: TriangleAlert, text: `${look.guestName(r.guestId)} was due ${fmtDate(r.checkIn)} and hasn't arrived — check in or mark no-show`, href: `/staff/reservations?open=${r.id}` })
    for (const q of requests.filter((x) => x.status !== 'resolved' && x.priority === 'high')) items.push({ tone: 'danger', icon: TriangleAlert, text: `${q.kind}: ${q.text} · ${q.guestName}`, href: '/staff/front-desk?tab=requests' })
    for (const room of rooms.filter((r) => r.hk === 'ooo')) items.push({ tone: 'neutral', icon: Wrench, text: `Room ${room.number} out of order: ${room.oooReason}`, href: '/staff/maintenance' })
    for (const m of maintenance.filter((x) => x.status !== 'resolved' && x.priority === 'urgent' && !x.roomId)) items.push({ tone: 'neutral', icon: Wrench, text: `${m.area}: ${m.issue}`, href: '/staff/maintenance' })
    const rank = (t: Tone) => SEVERITY.findIndex((s) => s.tone === t)
    return items.sort((a, b) => rank(a.tone) - rank(b.tone))
  }, [lists, balance, look, today, rooms, requests, maintenance, isManager, user.hasPin])

  const hour = lagosHour()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  // Closed once the business date has moved past the calendar date (the audit for today has run).
  const auditDone = !!today && today > todayISO()
  const canAudit = isManager || user.role === 'frontdesk'
  const urgent = attention.filter((a) => a.tone === 'danger').length

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {user.role === 'manager' && needsTeam && (
        <section className="rounded-xl border border-line bg-gold-soft p-5 text-sm">
          <h2 className="font-semibold">Set up your hotel team</h2>
          <p className="my-2">Start with a receptionist. Give each person their own account and select the role that matches their duties.</p>
          <div className="flex flex-wrap gap-5 font-medium text-gold-ink underline">
            <Link href="/staff/settings?setup=staff">Add staff accounts</Link>
            <Link href="/staff/inventory">Enter opening stock</Link>
            <Link href="/staff/services">Set service prices</Link>
          </div>
        </section>
      )}
      {/* ── Hero: tonight at a glance ── */}
      <section className="grain animate-rise relative overflow-hidden rounded-[22px] bg-noir text-cream shadow-sheet">
        <div aria-hidden className="pointer-events-none absolute -top-48 -right-20 size-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(239,186,10,0.20),transparent)]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-56 left-1/4 size-[420px] rounded-full bg-[radial-gradient(closest-side,rgba(246,239,224,0.06),transparent)]" />
        <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-10 lg:p-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.22em] text-gold/80 uppercase">
              <span>{hotel.name}</span>
              <span className="h-px w-6 bg-gold/40" />
              <span className="text-cream/50">{fmtDate(today, 'EEEE d MMMM')}</span>
            </div>
            <h1 className="mt-4 font-display text-[40px] leading-[1.02] font-normal sm:text-[52px]">
              {greeting},
              <br />
              <em className="text-gold">{user.name.split(' ')[0]}.</em>
            </h1>
            <p className="mt-4 max-w-md text-[14px] leading-relaxed text-cream/65">
              <span className="text-cream">{plural(lists.arrivalsPending, 'arrival')}</span> still to come and <span className="text-cream">{plural(lists.departuresPending, 'departure')}</span> to settle.{' '}
              {attention.length ? (
                <>
                  <span className={urgent ? 'text-[#ff8a7a]' : 'text-cream'}>{plural(attention.length, 'item')}</span> need attention{urgent ? `, ${urgent} urgent` : ''}.
                </>
              ) : (
                'Nothing needs attention.'
              )}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              {canAudit && (
                <Button variant="primary" disabled={auditDone} onClick={() => setAudit(true)} className="h-10 px-4">
                  <MoonStar className="size-4" /> {auditDone ? 'Night audit closed' : 'Run night audit'}
                </Button>
              )}
              {can('/staff/front-desk') && (
                <Link href="/staff/front-desk" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-4 text-[13px] font-medium text-cream/80 ring-1 ring-cream/15 transition-colors ring-inset hover:bg-cream/[0.06] hover:text-cream">
                  <ConciergeBell className="size-4" /> Open front desk
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center text-gold">
            <Ring value={occ} size={176}>
              <div className="text-[10px] font-semibold tracking-[0.2em] text-cream/45 uppercase">Occupancy</div>
              <div className="mt-1 font-display text-[46px] leading-none text-cream">
                {Math.round(occ * 100)}
                <span className="text-[22px] text-cream/60">%</span>
              </div>
              <div className="num mt-1.5 text-[11.5px] text-cream/55">
                {soldTonight} / {sellable} rooms
              </div>
            </Ring>
            {delta !== null && (
              <span className={cn('mt-3 inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium', delta >= 0 ? 'bg-[#2f7d4f]/25 text-[#7fd3a0]' : 'bg-[#b42318]/25 text-[#ff9a8f]')}>
                {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} pts vs last week
              </span>
            )}
          </div>

          <dl className="grid grid-cols-3 gap-4 border-t border-cream/10 pt-6 lg:grid-cols-1 lg:gap-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
            {[
              { icon: BedDouble, label: 'ADR tonight', value: nairaCompact(adr), sub: `${tonight.length} rooms sold` },
              { icon: BarChart3, label: 'RevPAR', value: nairaCompact(revpar), sub: 'Per sellable room' },
              { icon: Banknote, label: 'Posted today', value: nairaCompact(posted), sub: `${plural(todays.length, 'charge')} · net` },
            ].map((m, i) => (
              <div key={m.label} className={cn('min-w-0 lg:py-4', i > 0 && 'lg:border-t lg:border-cream/10')}>
                <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-cream/45 uppercase">
                  <m.icon className="size-3.5 text-gold/70" strokeWidth={1.8} />
                  {m.label}
                </dt>
                <dd className="num mt-1.5 truncate text-[22px] leading-none font-semibold tracking-[-0.02em] text-cream sm:text-[26px]">{m.value}</dd>
                <dd className="mt-1 truncate text-[11.5px] text-cream/45">{m.sub}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Headline figures ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={LogIn} tone="gold" label="Arrivals" href="/staff/front-desk" value={lists.arrivalsPending} unit="to arrive">
          <Meter value={lists.arrivals.length ? arrived / lists.arrivals.length : 0} />
          <div className="mt-2 flex justify-between text-xs text-ink-3">
            <span>
              {arrived} of {lists.arrivals.length} checked in
            </span>
            {vipArrivals > 0 && (
              <span className="inline-flex items-center gap-1 text-gold-ink">
                <Crown className="size-3" /> {vipArrivals} VIP
              </span>
            )}
          </div>
        </Kpi>
        <Kpi icon={LogOut} tone="info" label="Departures" href="/staff/front-desk?tab=departures" value={lists.departuresPending} unit="to settle">
          <Meter value={lists.departures.length ? out / lists.departures.length : 0} tone="info" />
          <div className="mt-2 text-xs text-ink-3">
            {out} of {lists.departures.length} checked out
          </div>
        </Kpi>
        <Kpi icon={Users} tone="ok" label="In house" value={guestsInHouse} unit="guests">
          {reports.loading ? <Skeleton className="h-9" /> : <Sparkline data={last30.map((s) => (s.roomsAvailable ? s.roomsSold / s.roomsAvailable : 0))} color="var(--ok)" height={36} />}
          <div className="mt-1.5 text-xs text-ink-3">{plural(lists.inHouse.length, 'room')} · occupancy, 30 days</div>
        </Kpi>
        <Kpi icon={Banknote} tone="gold" label="Revenue · 30 days" href={can('/staff/reports') ? '/staff/reports' : undefined} value={reports.loading ? '—' : nairaCompact(total30)}>
          {reports.loading ? <Skeleton className="h-9" /> : <Sparkline data={last30.map(total)} height={36} />}
          <div className="mt-1.5 flex justify-between text-xs text-ink-3">
            <span>Net of tax, closed days</span>
            {revDelta !== null && <span className={revDelta >= 0 ? 'text-ok' : 'text-danger'}>{(revDelta >= 0 ? '+' : '') + pct(revDelta, 1)}</span>}
          </div>
        </Kpi>
      </div>

      {/* ── Revenue + attention ── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel
          icon={BarChart3}
          title="Revenue · last 30 days"
          subtitle="Closed days up to last night's audit"
          actions={can('/staff/reports') && <PanelLink href="/staff/reports">Reports</PanelLink>}
          bodyClassName="p-4 pt-3"
        >
          <div className="mb-3 grid grid-cols-3 gap-3">
            {[
              { label: 'Rooms', value: split.rooms, color: 'var(--series-1)' },
              { label: 'Food & beverage', value: split.fnb, color: 'var(--series-2)' },
              { label: 'Other', value: split.other, color: 'var(--series-3)' },
            ].map((s) => (
              <div key={s.label} className="min-w-0 rounded-xl bg-sunken/70 px-3 py-2.5 ring-1 ring-line ring-inset">
                <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
                  <span className="size-2 rounded-[3px]" style={{ background: s.color }} />
                  <span className="truncate">{s.label}</span>
                </div>
                <div className="num mt-1 text-[15px] font-semibold tracking-[-0.01em]">{reports.loading ? '—' : nairaCompact(s.value)}</div>
              </div>
            ))}
          </div>
          {reports.loading ? <Skeleton className="h-[300px]" /> : <RevenueChart data={series} height={300} />}
        </Panel>

        <AttentionPanel items={attention} />
      </div>

      {/* ── Room map + today's movements ── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <RoomMap rooms={rooms} occMap={occMap} counts={counts} sellable={sellable} />
        <Movements />
      </div>

      {/* ── Activity + sentiment ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel icon={History} title="Recent activity" actions={can('/staff/audit') && <PanelLink href="/staff/audit">Audit log</PanelLink>} bodyClassName="px-4 py-3">
          {!can('/staff/audit') ? (
            <div className="py-8 text-center text-[13px] text-ink-3">Activity is visible to managers.</div>
          ) : activity.loading && !activity.data ? (
            <div className="space-y-3 py-1">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : (
            <ol className="relative">
              {(activity.data?.entries ?? []).map((a, i, all) => {
                const s = look.staffMember(a.userId)
                return (
                  <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < all.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[13px] w-px bg-line" />}
                    <Avatar initials={s?.initials ?? 'SY'} size="sm" tone={s ? 'dark' : 'neutral'} className="relative mt-0.5 size-[27px] ring-4 ring-surface" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[13px] font-semibold">{a.action}</span>
                        <span className="num shrink-0 text-[11.5px] text-ink-3">{fmtTime(a.at)}</span>
                      </div>
                      <div className="truncate text-xs text-ink-3">
                        <span className="text-ink-2">{look.actor(a.userId)}</span> · {a.detail}
                      </div>
                    </div>
                  </li>
                )
              })}
              {!activity.data?.entries.length && <li className="py-6 text-center text-[13px] text-ink-3">No activity yet today.</li>}
            </ol>
          )}
        </Panel>

        <Panel icon={Star} title="Guest sentiment" subtitle={surveys.length ? `Last ${plural(surveys.length, 'survey')}` : undefined} bodyClassName="p-5">
          {misc.loading && !misc.data ? (
            <Skeleton className="h-40" />
          ) : surveys.length ? (
            <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
              <div className="text-center sm:pr-6 sm:text-left">
                <div className="font-display text-[56px] leading-none">{avg('overall').toFixed(1)}</div>
                <Stars value={avg('overall')} className="mt-2 justify-center sm:justify-start" />
                <div className="mt-1.5 text-xs text-ink-3">out of 5 overall</div>
              </div>
              <div className="space-y-2.5">
                {(['cleanliness', 'service', 'food'] as const).map((k) => (
                  <div key={k} className="grid grid-cols-[84px_minmax(0,1fr)_28px] items-center gap-3 text-xs">
                    <span className="text-ink-2 capitalize">{k}</span>
                    <Meter value={avg(k) / 5} />
                    <span className="num text-right font-medium">{avg(k).toFixed(1)}</span>
                  </div>
                ))}
              </div>
              {quote && (
                <figure className="relative rounded-xl bg-sunken/70 px-4 py-3.5 ring-1 ring-line ring-inset sm:col-span-2">
                  <MessageSquareQuote className="absolute top-3.5 right-3.5 size-4 text-gold-ink/50" />
                  <blockquote className="pr-6 font-display text-[16px] leading-snug italic">“{quote.comment}”</blockquote>
                  <figcaption className="mt-2 text-xs text-ink-3">
                    {quote.guestName} · {fmtDate(quote.at.slice(0, 10))}
                  </figcaption>
                </figure>
              )}
            </div>
          ) : (
            <div className="py-8 text-center text-[13px] text-ink-3">No guest surveys yet.</div>
          )}
        </Panel>
      </div>

      {canAudit && <NightAuditModal open={audit} onClose={() => setAudit(false)} />}
    </div>
  )
}

/* ── Pieces ───────────────────────────────────────────────────────────────── */

function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-gold-ink transition-colors hover:bg-gold-soft">
      {children}
      <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
    </Link>
  )
}

function Kpi({ icon, tone, label, value, unit, href, children }: { icon: IconType; tone: Tone; label: string; value: React.ReactNode; unit?: string; href?: string; children?: React.ReactNode }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={icon} tone={tone} size="sm" />
          <span className="truncate text-[12.5px] font-semibold text-ink-2">{label}</span>
        </div>
        {href && <ArrowUpRight className="size-4 text-ink-3 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-gold-ink" />}
      </div>
      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="num text-[30px] leading-none font-semibold tracking-[-0.03em]">{value}</span>
        {unit && <span className="text-[12.5px] text-ink-3">{unit}</span>}
      </div>
      <div className="mt-4">{children}</div>
    </>
  )
  const cls = 'group block min-w-0 rounded-card border border-line bg-surface p-4 shadow-card transition-[border-color,box-shadow]'
  return href ? (
    <Link href={href} className={cn(cls, 'hover:border-gold-line')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('flex gap-0.5', className)} aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="relative inline-block size-4">
          <Star className="absolute inset-0 size-4 text-line-strong" />
          <span className="absolute inset-0 overflow-hidden" style={{ width: `${Math.max(0, Math.min(1, value - i + 1)) * 100}%` }}>
            <Star className="size-4 fill-gold text-gold" />
          </span>
        </span>
      ))}
    </div>
  )
}

function AttentionPanel({ items }: { items: Attention[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 6)
  return (
    <Panel icon={BellRing} tone={items.some((i) => i.tone === 'danger') ? 'danger' : 'gold'} title="Needs attention" subtitle={items.length ? plural(items.length, 'item') : 'All clear'} bodyClassName="flex flex-col">
      {items.length ? (
        <>
          <div className="flex flex-wrap gap-1.5 border-b border-line/70 px-4 py-2.5">
            {SEVERITY.map((s) => {
              const n = items.filter((i) => i.tone === s.tone).length
              return n ? (
                <Badge key={s.tone} tone={s.tone} dot>
                  {s.label} <span className="num opacity-70">{n}</span>
                </Badge>
              ) : null
            })}
          </div>
          <ul className={cn('scroll-thin divide-y divide-line/70', all && 'max-h-[460px] overflow-y-auto')}>
            {shown.map((a, i) => {
              const body = (
                <>
                  <IconTile icon={a.icon} tone={a.tone} size="sm" className="mt-0.5" />
                  <span className="flex-1 text-[13px] leading-snug">{a.text}</span>
                  {a.href && <ArrowRight className="mt-1 size-3.5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />}
                </>
              )
              return (
                <li key={i}>
                  {a.href ? (
                    <Link href={a.href} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-sunken/70">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
          {items.length > 6 && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-auto border-t border-line/70 px-4 py-2.5 text-left text-xs font-medium text-gold-ink hover:bg-sunken/70">
              {all ? 'Show fewer' : `Show all ${items.length}`}
            </button>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center px-4 py-12 text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-ok-soft text-ok">
            <Star className="size-5" />
          </span>
          <div className="mt-3 text-[13px] font-medium">All clear</div>
          <div className="mt-0.5 text-xs text-ink-3">Nothing needs attention right now.</div>
        </div>
      )}
    </Panel>
  )
}

function RoomMap({ rooms, occMap, counts, sellable }: { rooms: ReturnType<typeof useSortedRooms>; occMap: ReturnType<typeof occupants>; counts: Record<RoomState, number>; sellable: number }) {
  const look = useLookups()
  const [focus, setFocus] = useState<RoomState | null>(null)
  const floors = useMemo(() => {
    const m = new Map<number, typeof rooms>()
    for (const r of rooms) {
      if (!r.active) continue
      if (!m.has(r.floor)) m.set(r.floor, [])
      m.get(r.floor)!.push(r)
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0])
  }, [rooms])
  return (
    <Panel
      icon={Building2}
      title="The house tonight"
      subtitle={`${rooms.length} rooms · ${sellable} sellable · tap a state to highlight`}
      actions={<PanelLink href="/staff/housekeeping?view=rooms">Housekeeping</PanelLink>}
      bodyClassName="p-4"
    >
      <div className="mb-4 flex flex-wrap gap-1.5">
        {ROOM_STATES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={focus === s}
            onClick={() => setFocus((f) => (f === s ? null : s))}
            className={cn(
              'inline-flex h-7 items-center gap-2 rounded-full pr-2.5 pl-1.5 text-[11.5px] font-medium ring-1 transition-colors ring-inset',
              focus === s ? 'bg-ink text-canvas ring-ink' : 'text-ink-2 ring-line hover:ring-line-strong',
            )}
          >
            <span className={cn('size-4 rounded-[5px]', SWATCH[s])} />
            {ROOM_STATE_META[s].short}
            <span className="num opacity-60">{counts[s]}</span>
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {floors.map(([floor, list]) => (
          <div key={floor} className="flex items-start gap-3">
            <div className="w-8 shrink-0 pt-1.5 text-right">
              <div className="font-display text-[15px] leading-none">{floor}</div>
              <div className="mt-0.5 text-[9px] font-semibold tracking-[0.14em] text-ink-3 uppercase">Floor</div>
            </div>
            <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(38px,1fr))] gap-1">
              {list.map((room) => {
                const occ = occMap.get(room.id)
                const state = roomState(room, occ)
                const dim = focus && focus !== state
                const label = `Room ${room.number} · ${look.typeName(room.typeId)} · ${ROOM_STATE_META[state].label}${occ ? ` · ${look.guestName(occ.guestId)}` : ''}${room.oooReason ? ` · ${room.oooReason}` : ''}`
                return (
                  <Link
                    key={room.id}
                    href={occ ? `/staff/folio/${occ.id}` : '/staff/housekeeping?view=rooms'}
                    title={label}
                    aria-label={label}
                    className={cn(
                      'num relative flex h-8 items-center justify-center rounded-md text-[10.5px] font-semibold transition-[opacity,transform] hover:z-10 hover:scale-110 hover:shadow-pop',
                      SWATCH[state],
                      dim && 'opacity-15',
                    )}
                  >
                    {room.number}
                    {state === 'occupied_dirty' && <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-warn" />}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function Movements() {
  const lists = useFrontDeskLists()
  const look = useLookups()
  const balance = useBalances()
  const today = useToday()
  const [tab, setTab] = useState<'arrivals' | 'departures'>('arrivals')
  const arrivals = [...lists.arrivals].sort((a, b) => (a.status === 'checked_in' ? 1 : 0) - (b.status === 'checked_in' ? 1 : 0) || (a.eta ?? '99').localeCompare(b.eta ?? '99'))
  const departures = [...lists.departures].sort((a, b) => (a.status === 'checked_out' ? 1 : 0) - (b.status === 'checked_out' ? 1 : 0))
  const list = tab === 'arrivals' ? arrivals : departures
  return (
    <Panel icon={CalendarClock} title="Today's movements" actions={<Segmented value={tab} onChange={setTab} items={[{ value: 'arrivals', label: `Arrivals ${arrivals.length}` }, { value: 'departures', label: `Departures ${departures.length}` }]} />} bodyClassName="scroll-thin max-h-[440px] overflow-y-auto">
      <ul className="divide-y divide-line/70">
        {list.map((r) => {
          const room = look.room(r.roomId)
          const g = look.guest(r.guestId)
          const name = g ? `${g.firstName} ${g.lastName}` : 'Guest'
          const done = tab === 'arrivals' ? r.status === 'checked_in' : r.status === 'checked_out'
          const owing = tab === 'departures' && !done ? balance(r.id).balance : 0
          return (
            <li key={r.id}>
              <Link href={r.status === 'confirmed' ? `/staff/reservations?open=${r.id}` : `/staff/folio/${r.id}`} className={cn('flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-sunken/70', done && 'opacity-55')}>
                <Avatar initials={name.split(' ').map((p) => p[0]).join('').slice(0, 2)} size="md" tone={g?.vip ? 'gold' : 'neutral'} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-[13px] font-medium">
                    {name} {g?.vip && <VipMark />}
                  </div>
                  <div className="num truncate text-xs text-ink-3">
                    {tab === 'arrivals' ? (done && r.checkedInAt ? `In at ${fmtTime(r.checkedInAt)}` : `ETA ${r.eta ?? '—'}`) : r.checkOut < today ? 'Overdue' : 'Due today'} · {room ? `Room ${room.number}` : 'No room'}
                  </div>
                </div>
                {tab === 'arrivals' ? (
                  <Badge tone={done ? 'gold' : room && isReady(room) ? 'ok' : 'warn'} dot>
                    {done ? 'In' : room && isReady(room) ? 'Ready' : 'Not ready'}
                  </Badge>
                ) : done ? (
                  <Badge tone="neutral">Out</Badge>
                ) : owing > 0 ? (
                  <Badge tone="danger">{nairaCompact(owing)} due</Badge>
                ) : (
                  <Badge tone="ok" dot>
                    Settled
                  </Badge>
                )}
              </Link>
            </li>
          )
        })}
        {!list.length && <li className="px-4 py-12 text-center text-[13px] text-ink-3">No {tab} today.</li>}
      </ul>
    </Panel>
  )
}

function NightAuditModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = useToday()
  const reservations = useHotel((s) => s.reservations)
  const run = useHotel((s) => s.run)
  const [busy, setBusy] = useState(false)
  const inHouse = reservations.filter((r) => r.status === 'checked_in' && r.checkIn <= today && r.checkOut > today && !r.postedNights.includes(today))
  const pending = reservations.filter((r) => r.status === 'confirmed' && r.checkIn <= today)
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Run night audit"
      description={`Closes business date ${fmtDate(today, 'EEE d MMM yyyy')}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="dark"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              const r = await run<{ posted: number; noShows: number; next: string }>('system.nightAudit', {})
              setBusy(false)
              if (!r.ok) return toast.error('Night audit', r.error)
              toast.success('Night audit closed', `${plural(r.posted, 'room charge')} posted · ${plural(r.noShows, 'no-show')} · business date is now ${fmtDate(r.next, 'EEE d MMM')}.`)
              onClose()
            }}
          >
            Run audit
          </Button>
        </>
      }
    >
      <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-ink-2">
        <li>Post tonight&apos;s room charge to {plural(inHouse.length, 'in-house folio')} ({naira(inHouse.reduce((s, r) => s + r.rate, 0))} net)</li>
        <li>Release {plural(pending.length, 'arrival')} not yet checked in as no-shows</li>
        <li>Lock today&apos;s figures for the daily revenue report and email it to management</li>
        <li>Move the business date to {fmtDate(shift(today, 1), 'EEE d MMM')} and create stay-over cleaning tasks</li>
      </ol>
      {pending.length > 0 && (
        <Callout tone="warn" className="mt-4">
          {plural(pending.length, 'guest')} still expected today. Check them in first if they are on their way. The audit also runs automatically at 03:00.
        </Callout>
      )}
    </Modal>
  )
}
