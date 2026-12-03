'use client'

import { ArrowRight, BedDouble, Crown, KeyRound, MoonStar, Package, Receipt, Star, TriangleAlert, Wrench } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Avatar, Badge, Button, Callout, Panel, PageHeader, Skeleton, Stat, StatGrid, cn, toneBg, type Tone } from '@/components/ui'
import { occupiedOn, sellableCount } from '@/lib/availability'
import { fmtDate, fmtTime, lagosHour, shift } from '@/lib/dates'
import { naira, nairaCompact, pct, plural } from '@/lib/format'
import { ROOM_STATE_META, ROOM_STATES, isReady, occupants, roomState } from '@/lib/rooms'
import type { AuditEntry, DailyStat, Survey } from '@/lib/types'
import { useBalances, useCan, useFrontDeskLists, useHotelProfile, useLookups, useQuery, useSortedRooms, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { VipMark } from '@/components/staff/status'

const RevenueChart = dynamic(() => import('@/components/staff/charts').then((m) => m.RevenueChart), { ssr: false, loading: () => <Skeleton className="h-[250px]" /> })
const ChartLegend = dynamic(() => import('@/components/staff/charts').then((m) => m.ChartLegend), { ssr: false })

const SOFT: Record<Tone, string> = { neutral: 'bg-sunken text-ink-2', gold: 'bg-gold-soft', ok: 'bg-ok-soft', warn: 'bg-warn-soft', danger: 'bg-danger-soft', info: 'bg-info-soft', dark: 'bg-ink text-canvas' }

export default function DashboardPage() {
  const user = useUser()!
  const hotel = useHotelProfile()
  const today = useToday()
  const can = useCan()
  const reservations = useHotel((s) => s.reservations)
  const charges = useHotel((s) => s.charges)
  const maintenance = useHotel((s) => s.maintenance)
  const requests = useHotel((s) => s.requests)
  const settings = useHotel((s) => s.settings)!
  const rooms = useSortedRooms()
  const look = useLookups()
  const balance = useBalances()
  const lists = useFrontDeskLists()
  const [audit, setAudit] = useState(false)
  const reports = useQuery<{ stats: DailyStat[] }>(can('/staff/reports') || can('/staff/dashboard') ? { type: 'reports', days: 30 } : null)
  const activity = useQuery<{ entries: AuditEntry[] }>(can('/staff/audit') ? { type: 'audit', limit: 7 } : null)
  const misc = useQuery<{ surveys: Survey[] }>({ type: 'misc' })
  const isManager = user.role === 'manager'

  const sellable = sellableCount(rooms)
  const soldTonight = occupiedOn(reservations, today)
  const occ = sellable ? soldTonight / sellable : 0
  const lastWeek = reports.data?.stats.find((s) => s.date === shift(today, -7))
  const delta = lastWeek && lastWeek.roomsAvailable ? Math.round((occ - lastWeek.roomsSold / lastWeek.roomsAvailable) * 100) : null
  const tonight = reservations.filter((r) => (r.status === 'confirmed' || r.status === 'checked_in') && r.checkIn <= today && r.checkOut > today)
  const adr = tonight.length ? tonight.reduce((s, r) => s + r.rate, 0) / tonight.length : 0
  const todays = charges.filter((c) => c.date === today && !c.void)
  const posted = todays.reduce((s, c) => s + c.amount, 0)
  const arrived = lists.arrivals.filter((r) => r.status === 'checked_in').length
  const out = lists.departures.filter((r) => r.status === 'checked_out').length
  const occMap = useMemo(() => occupants(reservations), [reservations])
  const counts = useMemo(() => {
    const c = Object.fromEntries(ROOM_STATES.map((s) => [s, 0])) as Record<string, number>
    for (const r of rooms) c[roomState(r, occMap.get(r.id))]++
    return c
  }, [rooms, occMap])
  const series = (reports.data?.stats ?? []).map((s) => ({ date: s.date, rooms: s.roomRevenue, fnb: s.fnbRevenue, other: s.otherRevenue }))
  const total30 = series.reduce((s, d) => s + d.rooms + d.fnb + d.other, 0)
  const surveys = misc.data?.surveys ?? []
  const rating = surveys.length ? surveys.reduce((s, x) => s + x.overall, 0) / surveys.length : 0

  const attention = useMemo(() => {
    const items: { tone: Tone; icon: typeof Receipt; text: string; href?: string }[] = []
    if (isManager && !user.hasPin) items.push({ tone: 'gold', icon: KeyRound, text: 'Set your personal approval PIN so front-desk staff can get voids and refunds approved', href: '/staff/account' })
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
    return items
  }, [lists, balance, look, today, rooms, requests, maintenance, isManager, user.hasPin])

  const hour = lagosHour()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const auditDone = settings.lastAuditDate === today
  const arrivalsSorted = [...lists.arrivals].sort((a, b) => (a.status === 'checked_in' ? 1 : 0) - (b.status === 'checked_in' ? 1 : 0) || (a.eta ?? '99').localeCompare(b.eta ?? '99'))

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow={hotel.name}
        title={`${greeting}, ${user.name.split(' ')[0]}`}
        description={fmtDate(today, 'EEEE d MMMM yyyy')}
        actions={
          (isManager || user.role === 'frontdesk') && (
            <Button variant={auditDone ? 'secondary' : 'dark'} disabled={auditDone} onClick={() => setAudit(true)}>
              <MoonStar className="size-4" /> {auditDone ? 'Night audit closed' : 'Run night audit'}
            </Button>
          )
        }
      />

      <StatGrid className="grid-cols-2 lg:grid-cols-5">
        <Stat
          label="Occupancy tonight"
          value={pct(occ)}
          sub={
            <>
              {delta !== null && <span className={delta >= 0 ? 'text-ok' : 'text-danger'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} pts vs last week · </span>}
              {soldTonight} of {sellable} rooms
            </>
          }
        />
        <Stat label="Arrivals" value={lists.arrivalsPending} sub={`${arrived} of ${lists.arrivals.length} checked in`} href="/staff/front-desk" />
        <Stat label="Departures" value={lists.departuresPending} sub={`${out} of ${lists.departures.length} checked out`} href="/staff/front-desk?tab=departures" />
        <Stat label="ADR tonight" value={nairaCompact(adr)} sub={`Room revenue ${nairaCompact(adr * tonight.length)}`} />
        <Stat label="Posted today" value={nairaCompact(posted)} sub={`${plural(todays.length, 'charge')} · net of tax`} className="col-span-2 lg:col-span-1" />
      </StatGrid>

      <div className="grid-cols-1 mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Revenue · last 30 days" subtitle={`${nairaCompact(total30)} net · closed days up to last night's audit`} actions={can('/staff/reports') && <Link href="/staff/reports" className="text-xs font-medium text-gold-ink hover:underline">Reports</Link>} bodyClassName="p-4">
          <ChartLegend items={[{ label: 'Rooms', color: 'var(--series-1)' }, { label: 'Food & beverage', color: 'var(--series-2)' }, { label: 'Other', color: 'var(--series-3)' }]} />
          <div className="mt-3">{reports.loading ? <Skeleton className="h-[250px]" /> : <RevenueChart data={series} />}</div>
        </Panel>
        <Panel title="Needs attention" subtitle={plural(attention.length, 'item')} bodyClassName="scroll-thin max-h-[340px] overflow-y-auto">
          {attention.length ? (
            <ul className="divide-y divide-line">
              {attention.map((a, i) => {
                const Icon = a.icon
                const body = (
                  <>
                    <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg', SOFT[a.tone])}>
                      <Icon className={cn('size-3.5', a.tone === 'danger' && 'text-danger', a.tone === 'warn' && 'text-warn', a.tone === 'gold' && 'text-gold-ink')} />
                    </span>
                    <span className="flex-1 text-[13px]">{a.text}</span>
                    {a.href && <ArrowRight className="mt-1 size-3.5 shrink-0 text-ink-3" />}
                  </>
                )
                return (
                  <li key={i}>
                    {a.href ? (
                      <Link href={a.href} className="flex items-start gap-3 px-4 py-3 hover:bg-sunken">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-start gap-3 px-4 py-3">{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="px-4 py-10 text-center text-[13px] text-ink-3">All clear. Nothing needs attention right now.</div>
          )}
        </Panel>
      </div>

      <div className="grid-cols-1 mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Arrivals today" actions={<Link href="/staff/front-desk" className="text-xs font-medium text-gold-ink hover:underline">Front desk</Link>} bodyClassName="scroll-thin max-h-[360px] overflow-y-auto">
          <ul className="divide-y divide-line">
            {arrivalsSorted.map((r) => {
              const room = look.room(r.roomId)
              const g = look.guest(r.guestId)
              return (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                  <span className="num w-11 shrink-0 text-xs text-ink-3">{r.status === 'checked_in' && r.checkedInAt ? fmtTime(r.checkedInAt) : (r.eta ?? '—')}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {g ? `${g.firstName} ${g.lastName}` : 'Guest'} {g?.vip && <VipMark />}
                  </span>
                  <span className="num text-xs text-ink-2">{room?.number ?? 'No room'}</span>
                  <Badge tone={r.status === 'checked_in' ? 'gold' : room && isReady(room) ? 'ok' : 'warn'} dot>
                    {r.status === 'checked_in' ? 'In' : room && isReady(room) ? 'Ready' : 'Not ready'}
                  </Badge>
                </li>
              )
            })}
            {!arrivalsSorted.length && <li className="px-4 py-8 text-center text-[13px] text-ink-3">No arrivals today.</li>}
          </ul>
        </Panel>

        <Panel title="Rooms right now" subtitle={`${rooms.length} rooms · ${sellable} sellable`} bodyClassName="p-4">
          <div className="flex h-3 overflow-hidden rounded-full bg-sunken">
            {ROOM_STATES.map((s) => (counts[s] ? <span key={s} title={`${ROOM_STATE_META[s].label}: ${counts[s]}`} className={cn(toneBg(ROOM_STATE_META[s].tone), s === 'occupied_dirty' && 'opacity-50')} style={{ width: `${(counts[s]! / rooms.length) * 100}%` }} /> : null))}
          </div>
          <ul className="mt-4 space-y-2">
            {ROOM_STATES.map((s) => (
              <li key={s} className="flex items-center justify-between text-[13px]">
                <Badge tone={ROOM_STATE_META[s].tone} dot>
                  {ROOM_STATE_META[s].label}
                </Badge>
                <span className="num font-medium">{counts[s]}</span>
              </li>
            ))}
          </ul>
          {surveys.length > 0 && (
            <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[13px]">
              <span className="text-ink-2">Guest rating · last {surveys.length} surveys</span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Star className="size-3.5 fill-gold text-gold" /> {rating.toFixed(1)}
              </span>
            </div>
          )}
        </Panel>

        <Panel title="Recent activity" actions={can('/staff/audit') && <Link href="/staff/audit" className="text-xs font-medium text-gold-ink hover:underline">Audit log</Link>} bodyClassName="scroll-thin max-h-[360px] overflow-y-auto">
          {can('/staff/audit') ? (
            <ul className="divide-y divide-line">
              {(activity.data?.entries ?? []).map((a) => {
                const s = look.staffMember(a.userId)
                return (
                  <li key={a.id} className="flex items-start gap-3 px-4 py-2.5">
                    <Avatar initials={s?.initials ?? 'SY'} size="sm" tone={s ? 'dark' : 'neutral'} />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-2 text-[13px]">
                        <span className="font-medium">{a.action}</span>
                        <span className="num shrink-0 text-xs text-ink-3">{fmtTime(a.at)}</span>
                      </div>
                      <div className="truncate text-xs text-ink-3">
                        {look.actor(a.userId)} · {a.detail}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="px-4 py-8 text-center text-[13px] text-ink-3">Activity is visible to managers.</div>
          )}
        </Panel>
      </div>

      {(isManager || user.role === 'frontdesk') && <NightAuditModal open={audit} onClose={() => setAudit(false)} />}
      <div className="mt-6 flex items-center gap-2 text-xs text-ink-3">
        <Package className="size-3.5" /> Stock alerts and purchase orders are on the Inventory screen.
      </div>
    </div>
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
