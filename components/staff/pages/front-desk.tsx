'use client'

import { CircleCheckIcon, LogInIcon, LogOutIcon, MessageSquareWarningIcon, NotebookPenIcon, Plus, Search, SprayCanIcon, UserPlus, UsersIcon } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, EmptyState, Field, Input, Panel, PageHeader, Select, Stat, StatGrid, Table, Tabs, Td, Textarea, Th, cn, toneBg } from '@/components/ui'
import { fmtDate, fmtDateTime, fmtTime, nightsBetween } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { SUPERVISOR_TEAMS } from '@/lib/permissions'
import { stayQuote } from '@/lib/pricing'
import { ROOM_STATE_META, isReady, occupants, roomState } from '@/lib/rooms'
import type { GuestRequest, Handover, Reservation } from '@/lib/types'
import { useBalances, useFrontDeskLists, useHotelProfile, useLookups, useQuery, useSortedRooms, useTaxes, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { cardTask } from '@/lib/card-tasks'
import { UsbStatus } from '../usb-status'
import { CheckInModal } from '../check-in'
import { NewReservationModal, type NewResDefaults } from '../new-reservation'
import { ReservationDrawer } from '../reservation-drawer'
import { RoomStateBadge, SourceLabel, VipMark } from '../status'

type Tab = 'cards' | 'arrivals' | 'departures' | 'inhouse' | 'rooms' | 'requests' | 'handover'

export default function FrontDesk() {
  const params = useSearchParams()
  const router = useRouter()
  const today = useToday()
  const hotel = useHotelProfile()
  const lists = useFrontDeskLists()
  const look = useLookups()
  const rooms = useSortedRooms()
  const reservations = useHotel((s) => s.reservations)
  const requests = useHotel((s) => s.requests)
  const balance = useBalances()
  const taxes = useTaxes()
  const [tab, setTabState] = useState<Tab>((params.get('tab') as Tab) || 'arrivals')
  const setTab = (t: Tab) => {
    setTabState(t)
    router.replace(`/staff/front-desk?tab=${t}`, { scroll: false })
  }
  const [q, setQ] = useState('')
  const [drawer, setDrawer] = useState<string | null>(null)
  const [checkIn, setCheckIn] = useState<string | null>(null)
  const [newRes, setNewRes] = useState<NewResDefaults | null>(null)

  const occ = useMemo(() => occupants(reservations), [reservations])
  const match = (r: Reservation) => {
    const t = q.trim().toLowerCase()
    if (!t) return true
    return look.guestName(r.guestId).toLowerCase().includes(t) || r.code.toLowerCase().includes(t) || look.roomNo(r.roomId).includes(t)
  }
  const vacant = rooms.filter((r) => !occ.has(r.id) && r.hk !== 'ooo')
  const inHouseGuests = lists.inHouse.reduce((s, r) => s + r.adults + r.children, 0)
  const run = useHotel((s) => s.run)
  const cards = reservations.filter(r => cardTask(r)).sort((a, b) => a.checkOut.localeCompare(b.checkOut))
  const visibleCards = cards.filter(match)
  async function resolveReturn(r: Reservation, outcome: 'returned' | 'loss-reported') {
    const confirmText = outcome === 'returned' ? 'All cards returned' : 'Loss reported and hotel procedure completed'
    if (!window.confirm(confirmText + ' for ' + r.code + '? This records a staff action only.')) return
    const result = await run('reservation.resolveCardReturn', { id: r.id, outcome })
    if (!result.ok) return toast.error('Unable to close follow-up', result.error)
    toast.success('Card follow-up recorded')
  }
  const openRequests = requests.filter((r) => r.status !== 'resolved')

  const arrivals = [...lists.arrivals, ...lists.lateArrivals].filter(match).sort((a, b) => (a.status === 'checked_in' ? 1 : 0) - (b.status === 'checked_in' ? 1 : 0) || (a.eta ?? '99').localeCompare(b.eta ?? '99'))
  const departures = lists.departures.filter(match).sort((a, b) => (a.status === 'checked_out' ? 1 : 0) - (b.status === 'checked_out' ? 1 : 0))
  const inHouse = lists.inHouse.filter(match).sort((a, b) => look.roomNo(a.roomId).localeCompare(look.roomNo(b.roomId), undefined, { numeric: true }))

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader
        title="Front desk"
        description={`${fmtDate(today, 'EEEE d MMMM')} · check-in from ${hotel.checkInTime}, check-out by ${hotel.checkOutTime}`}
        actions={
          <>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Guest, booking or room" className="pl-8" />
            </div>
            <Button onClick={() => setNewRes({})}>
              <Plus className="size-4" /> Reservation
            </Button>
            <Button variant="primary" onClick={() => setNewRes({ walkIn: true })}>
              <UserPlus className="size-4" /> Walk-in
            </Button>
          </>
        }
      />

      <StatGrid className="grid-cols-2 md:grid-cols-5">
        <Stat icon={LogInIcon} label="Arrivals" value={`${lists.arrivals.length - lists.arrivalsPending} / ${lists.arrivals.length}`} sub={`${lists.arrivalsPending} still to arrive`} />
        <Stat icon={LogOutIcon} label="Departures" value={`${lists.departures.length - lists.departuresPending} / ${lists.departures.length}`} sub={`${lists.departuresPending} still to check out`} />
        <Stat icon={UsersIcon} label="In house" value={lists.inHouse.length} sub={plural(inHouseGuests, 'guest')} />
        <Stat icon={CircleCheckIcon} label="Rooms ready" value={vacant.filter(isReady).length} sub="Vacant, clean or inspected" tone="ok" />
        <Stat icon={SprayCanIcon} label="Rooms dirty" value={vacant.filter((r) => r.hk === 'dirty').length} sub="Vacant, waiting for housekeeping" tone={vacant.some((r) => r.hk === 'dirty') ? 'warn' : undefined} className="col-span-2 md:col-span-1" />
      </StatGrid>

      <Tabs
        className="mt-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'arrivals', label: 'Arrivals', count: lists.arrivalsPending + lists.lateArrivals.length },
          { value: 'departures', label: 'Departures', count: lists.departuresPending },
          { value: 'inhouse', label: 'In house', count: lists.inHouse.length },
          { value: 'cards', label: 'Key cards', count: cards.length },
          { value: 'rooms', label: 'Room status' },
          { value: 'requests', label: 'Requests', count: openRequests.length },
          { value: 'handover', label: 'Daily notes' },
        ]}
      />

      <div className="mt-4">
        {tab === 'arrivals' && (
          <Panel>
            {arrivals.length ? (
              <Table minWidth={900}>
                <thead>
                  <tr>
                    <Th>Guest</Th>
                    <Th>Room</Th>
                    <Th>Stay</Th>
                    <Th>ETA</Th>
                    <Th>Source</Th>
                    <Th align="right">Due on arrival</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {arrivals.map((r) => {
                    const g = look.guest(r.guestId)
                    const room = look.room(r.roomId)
                    const arrived = r.status === 'checked_in'
                    const nights = nightsBetween(r.checkIn, r.checkOut)
                    const due = Math.max(0, stayQuote(r.rate, nights, taxes).total + Math.max(0, balance(r.id).total) - balance(r.id).paid)
                    return (
                      <tr key={r.id} className={cn(arrived && 'bg-sunken/60')}>
                        <Td>
                          <button type="button" onClick={() => setDrawer(r.id)} className="text-left">
                            <span className="flex flex-wrap items-center gap-1.5 font-medium hover:underline">
                              {g ? `${g.firstName} ${g.lastName}` : 'Guest'} {g?.vip && <VipMark />}
                            </span>
                            <span className="block text-xs text-ink-3">
                              {r.code}
                              {r.checkIn < today && <span className="text-warn"> · due {fmtDate(r.checkIn)}</span>}
                              {r.preCheckIn && <span className="text-ok"> · checked in online</span>}
                            </span>
                          </button>
                        </Td>
                        <Td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {room ? <span className="num font-medium">{room.number}</span> : <Badge tone="warn">Not assigned</Badge>}
                            {room && !arrived && (
                              <Badge tone={isReady(room) ? 'ok' : 'warn'} dot>
                                {isReady(room) ? 'Ready' : 'Not ready'}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-ink-3">{look.typeName(r.typeId)}</div>
                        </Td>
                        <Td>
                          {plural(nights, 'night')}
                          <div className="text-xs text-ink-3">until {fmtDate(r.checkOut, 'EEE d MMM')}</div>
                        </Td>
                        <Td className="num">{arrived && r.checkedInAt ? <span className="text-ink-3">In at {fmtTime(r.checkedInAt)}</span> : (r.eta ?? '—')}</Td>
                        <Td>
                          <SourceLabel source={r.source} />
                        </Td>
                        <Td align="right">{arrived ? '—' : due === 0 ? <span className="text-ok">Prepaid</span> : naira(due)}</Td>
                        <Td className="text-right">
                          {arrived ? (
                            <Badge tone="gold">Checked in</Badge>
                          ) : (
                            <Button size="sm" variant="primary" onClick={() => setCheckIn(r.id)}>
                              Check in
                            </Button>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No arrivals match" />
            )}
          </Panel>
        )}

        {tab === 'departures' && (
          <Panel>
            {departures.length ? (
              <Table minWidth={760}>
                <thead>
                  <tr>
                    <Th>Guest</Th>
                    <Th>Room</Th>
                    <Th>Stayed</Th>
                    <Th>Source</Th>
                    <Th align="right">Balance</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {departures.map((r) => {
                    const g = look.guest(r.guestId)
                    const out = r.status === 'checked_out'
                    const b = balance(r.id).balance
                    return (
                      <tr key={r.id} className={cn(out && 'bg-sunken/60')}>
                        <Td>
                          <button type="button" onClick={() => setDrawer(r.id)} className="text-left">
                            <span className="flex flex-wrap items-center gap-1.5 font-medium hover:underline">
                              {g ? `${g.firstName} ${g.lastName}` : 'Guest'} {g?.vip && <VipMark />}
                            </span>
                            <span className="block text-xs text-ink-3">
                              {r.code}
                              {r.checkOut < today && <span className="text-danger"> · overdue since {fmtDate(r.checkOut)}</span>}
                            </span>
                          </button>
                        </Td>
                        <Td className="num font-medium">{look.roomNo(r.roomId)}</Td>
                        <Td>
                          {fmtDate(r.checkIn)} – {fmtDate(r.checkOut)}
                          <div className="text-xs text-ink-3">{plural(nightsBetween(r.checkIn, r.checkOut), 'night')}</div>
                        </Td>
                        <Td>
                          <SourceLabel source={r.source} />
                        </Td>
                        <Td align="right">{out ? <span className="text-ink-3">Settled</span> : b > 0 ? <span className="font-medium text-danger">{naira(b)}</span> : <span className="text-ok">Paid</span>}</Td>
                        <Td className="text-right">
                          {out ? (
                            <span className="text-xs text-ink-3">
                              {r.invoiceNo} · out at {r.checkedOutAt ? fmtTime(r.checkedOutAt) : '—'}
                            </span>
                          ) : (
                            <Link href={`/staff/folio/${r.id}?action=checkout`}>
                              <Button size="sm" variant="primary">
                                Check out →
                              </Button>
                            </Link>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No departures match" />
            )}
          </Panel>
        )}

        {tab === 'inhouse' && (
          <Panel>
            {inHouse.length ? (
              <Table minWidth={820}>
                <thead>
                  <tr>
                    <Th>Room</Th>
                    <Th>Guest</Th>
                    <Th>Arrived</Th>
                    <Th>Departs</Th>
                    <Th>Rate</Th>
                    <Th align="right">Balance</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {inHouse.map((r) => {
                    const g = look.guest(r.guestId)
                    const b = balance(r.id).balance
                    return (
                      <tr key={r.id} className="hover:bg-sunken/50">
                        <Td>
                          <span className="num font-medium">{look.roomNo(r.roomId)}</span>
                          <div className="text-xs text-ink-3">{look.typeName(r.typeId)}</div>
                        </Td>
                        <Td>
                          <button type="button" onClick={() => setDrawer(r.id)} className="flex flex-wrap items-center gap-1.5 text-left font-medium hover:underline">
                            {g ? `${g.firstName} ${g.lastName}` : 'Guest'} {g?.vip && <VipMark />}
                          </button>
                        </Td>
                        <Td>{fmtDate(r.checkIn)}</Td>
                        <Td>{r.checkOut <= today ? <Badge tone="warn">Today</Badge> : fmtDate(r.checkOut, 'EEE d MMM')}</Td>
                        <Td>
                          {naira(r.rate)} <span className="text-xs text-ink-3">{look.plan(r.ratePlan)}</span>
                        </Td>
                        <Td align="right" className={b > 0 ? 'text-danger' : ''}>
                          {naira(b)}
                        </Td>
                        <Td className="text-right">
                          <Link href={`/staff/folio/${r.id}`} className="text-xs font-medium text-gold-ink hover:underline">
                            Folio
                          </Link>
                        </Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No guests in house" />
            )}
          </Panel>
        )}

        {tab === 'cards' && (
          <Panel title="Key cards" bodyClassName="p-4">
            <UsbStatus />
            <p className="mb-4 text-sm text-ink-2">Issue cards and handle missing cards in CardLock. Recording a result here does not change door access.</p>
            {!visibleCards.length && <p className="py-4">{q ? 'No matching card tasks.' : 'No outstanding card tasks.'}</p>}
            {visibleCards.map(r => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
                <div>
                  <div className="font-semibold">Room {look.roomNo(r.roomId)} / {cardTask(r)}</div>
                  <p className="text-xs text-ink-2">{r.code} / {look.guestName(r.guestId)} / Departure {fmtDate(r.checkOut)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {r.status === 'checked_out' && <>
                    <Button size="sm" onClick={() => resolveReturn(r, 'returned')}>All returned</Button>
                    <Button size="sm" onClick={() => resolveReturn(r, 'loss-reported')}>Loss handled</Button>
                  </>}
                  <Link href={`/staff/folio/${r.id}`} className="text-sm font-medium text-gold-ink underline">Open folio</Link>
                </div>
              </div>
            ))}
          </Panel>
        )}
        {tab === 'rooms' && <RoomBoard onOpen={setDrawer} />}
        {tab === 'requests' && <Requests />}
        {tab === 'handover' && <HandoverPanel />}
      </div>

      <ReservationDrawer resId={drawer} onClose={() => setDrawer(null)} />
      {checkIn && <CheckInModal resId={checkIn} onClose={() => setCheckIn(null)} />}
      <NewReservationModal open={!!newRes} defaults={newRes ?? undefined} onClose={() => setNewRes(null)} onCreated={(res, now) => now && setCheckIn(res.id)} />
    </div>
  )
}

function RoomBoard({ onOpen }: { onOpen: (id: string) => void }) {
  const rooms = useSortedRooms()
  const reservations = useHotel((s) => s.reservations)
  const today = useToday()
  const look = useLookups()
  const occ = useMemo(() => occupants(reservations), [reservations])
  const arriving = useMemo(() => new Map(reservations.filter((r) => r.status === 'confirmed' && r.checkIn === today && r.roomId).map((r) => [r.roomId!, r])), [reservations, today])
  const floors = [...new Set(rooms.map((r) => r.floor))].sort()
  const counts = new Map<string, number>()
  for (const r of rooms) {
    const s = roomState(r, occ.get(r.id))
    counts.set(s, (counts.get(s) ?? 0) + 1)
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[...counts.entries()].map(([s, n]) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <RoomStateBadge state={s as never} short /> <span className="num text-xs text-ink-3">{n}</span>
          </span>
        ))}
      </div>
      {floors.map((f) => (
        <Panel key={f} title={`Floor ${f}`} subtitle={look.typeName(rooms.find((r) => r.floor === f)!.typeId)} bodyClassName="grid grid-cols-3 gap-2 p-3 sm:grid-cols-5 lg:grid-cols-8 2xl:grid-cols-10">
          {rooms
            .filter((r) => r.floor === f)
            .map((room) => {
              const occupant = occ.get(room.id)
              const arrival = arriving.get(room.id)
              const state = roomState(room, occupant)
              const meta = ROOM_STATE_META[state]
              const target = occupant ?? arrival
              const context = occupant ? `${look.guest(occupant.guestId)?.lastName ?? ''}${occupant.checkOut <= today ? ' · due out' : ''}` : arrival ? `Arriving: ${look.guest(arrival.guestId)?.lastName ?? ''}` : room.hk === 'ooo' ? (room.oooReason?.split('—')[0] ?? '') : ''
              return (
                <button
                  key={room.id}
                  type="button"
                  disabled={!target}
                  onClick={() => target && onOpen(target.id)}
                  className={cn('relative overflow-hidden rounded-lg border border-line bg-surface py-2 pr-2 pl-3 text-left transition-colors enabled:hover:border-line-strong enabled:hover:bg-sunken disabled:cursor-default')}
                >
                  <span className={cn('absolute inset-y-0 left-0 w-[3px]', toneBg(meta.tone), state === 'occupied_dirty' && 'opacity-50')} />
                  <div className="num text-[15px] font-semibold">{room.number}</div>
                  <div className="truncate text-[11px] text-ink-2">{meta.short}</div>
                  <div className="truncate text-[11px] text-ink-3">{context || '\u00a0'}</div>
                </button>
              )
            })}
        </Panel>
      ))}
    </div>
  )
}

export function Requests({ housekeeping = false }: { housekeeping?: boolean }) {
  const requests = useHotel((s) => s.requests)
  const reservations = useHotel((s) => s.reservations)
  const inHouse = useMemo(() => reservations.filter((r) => r.status === 'checked_in'), [reservations])
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [form, setForm] = useState<null | Partial<GuestRequest>>(null)
  const manager = useHotel(s => s.user?.role === 'manager')
  const sorted = requests.filter(q => !housekeeping || SUPERVISOR_TEAMS.some(team => team === q.dept)).sort((a, b) => (a.status === 'resolved' ? 1 : 0) - (b.status === 'resolved' ? 1 : 0) || (a.priority === 'high' ? -1 : 0) - (b.priority === 'high' ? -1 : 0) || b.createdAt.localeCompare(a.createdAt))
  const save = async () => {
    if (!form) return
    const res = inHouse.find((r) => r.id === form.resId)
    const data = { resId: form.resId, roomId: res?.roomId ?? form.roomId, guestName: res ? look.guestName(res.guestId) : form.guestName || 'Walk-up guest', kind: form.kind ?? 'Request', dept: form.dept ?? 'Front desk', text: form.text ?? '', status: form.status ?? 'open', priority: form.priority ?? 'normal', resolution: form.resolution }
    const r = await run('entity.save', { entity: 'request', id: form.id, data })
    if (!r.ok) return toast.error('Not saved', r.error)
    toast.success(form.id ? 'Request updated' : 'Request logged')
    setForm(null)
  }
  const setStatus = async (q: GuestRequest, status: GuestRequest['status']) => {
    const { id, createdAt, createdBy, resolvedAt, ...data } = q
    void createdAt
    void createdBy
    void resolvedAt
    const r = await run('entity.save', { entity: 'request', id, data: { ...data, status } })
    if (!r.ok) toast.error('Not saved', r.error)
  }
  return (
    <Panel icon={MessageSquareWarningIcon} title="Guest requests and complaints" subtitle="Routed to the right team and tracked until resolved" actions={<Button size="sm" variant="primary" onClick={() => setForm({ kind: 'Request', dept: 'Housekeeping', priority: 'normal', status: 'open' })}><Plus className="size-3.5" />Log request</Button>}>
      {sorted.length ? (
        <ul className="divide-y divide-line">
          {sorted.map((q) => (
            <li key={q.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <Badge tone={q.kind === 'Complaint' ? 'danger' : 'neutral'}>{q.kind}</Badge>
                  {q.priority === 'high' && <Badge tone="warn">High</Badge>}
                  <span className="font-medium">{q.text}</span>
                </div>
                <div className="mt-0.5 text-xs text-ink-3">
                  {q.guestName}
                  {q.roomId ? ` · Room ${look.roomNo(q.roomId)}` : ''} · {q.dept} · {fmtDateTime(q.createdAt)} by {look.actor(q.createdBy)}
                  {q.resolution ? ` · ${q.resolution}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {q.dept === 'Housekeeping' && !housekeeping && !manager && q.status !== 'resolved' ? (
                  <Badge>{q.status === 'open' ? 'With supervisor' : 'In progress'}</Badge>
                ) : q.status !== 'resolved' ? (
                  <>
                    {q.status === 'open' && (
                      <Button size="sm" onClick={() => setStatus(q, 'in_progress')}>
                        Start
                      </Button>
                    )}
                    <Button size="sm" variant="primary" onClick={() => setForm({ ...q, status: 'resolved' })}>
                      Resolve
                    </Button>
                  </>
                ) : (
                  <Badge tone="ok">Resolved</Badge>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No open requests" body="Log extra pillows, taxis, complaints and anything a guest asks for, so nothing gets lost during the day." />
      )}
      {form && (
        <Modal
          open
          onClose={() => setForm(null)}
          title={form.id ? 'Resolve request' : 'Log a request'}
          footer={
            <>
              <Button onClick={() => setForm(null)}>Cancel</Button>
              <Button variant="primary" disabled={!form.text || form.text.length < 2} onClick={save}>
                Save
              </Button>
            </>
          }
        >
          <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
            <Field label="Guest">
              <Select value={form.resId ?? ''} onChange={(e) => setForm({ ...form, resId: e.target.value || undefined })} disabled={!!form.id}>
                <option value="">Not in house / walk-up</option>
                {inHouse
                  .sort((a, b) => look.roomNo(a.roomId).localeCompare(look.roomNo(b.roomId), undefined, { numeric: true }))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      Room {look.roomNo(r.roomId)} · {look.guestName(r.guestId)}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Type">
              <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as GuestRequest['kind'] })}>
                <option>Request</option>
                <option>Complaint</option>
              </Select>
            </Field>
            <Field label="Team">
              <Select disabled={!!form.id} value={form.dept} onChange={(e) => setForm({ ...form, dept: e.target.value as GuestRequest['dept'] })}>
                {(housekeeping ? SUPERVISOR_TEAMS : ['Front desk', 'Housekeeping', 'Maintenance', 'Restaurant', 'Concierge']).map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as GuestRequest['priority'] })}>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </Select>
            </Field>
          </div>
          <Field label="What does the guest need?" className="mt-3">
            <Textarea rows={2} value={form.text ?? ''} onChange={(e) => setForm({ ...form, text: e.target.value })} disabled={!!form.id} />
          </Field>
          {form.id && (
            <Field label="Resolution" className="mt-3">
              <Input value={form.resolution ?? ''} onChange={(e) => setForm({ ...form, resolution: e.target.value })} placeholder="What was done" />
            </Field>
          )}
        </Modal>
      )}
    </Panel>
  )
}

function HandoverPanel() {
  const { data, reload } = useQuery<{ handovers: Handover[] }>({ type: 'misc' })
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [note, setNote] = useState('')
  const [cash, setCash] = useState('')
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <Panel icon={NotebookPenIcon} title="Daily notes" subtitle="Front desk notes and cash counts by business date">
        <ul className="divide-y divide-line">
          {(data?.handovers ?? []).map((h) => (
            <li key={h.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
                <span>
                  {h.businessDate && <Badge>{fmtDate(h.businessDate)}</Badge>} <span className="ml-1">{look.actor(h.by)}</span>
                </span>
                <span>
                  {fmtDateTime(h.at)}
                  {h.cashCounted !== undefined ? ` · cash ${naira(h.cashCounted)}` : ''}
                </span>
              </div>
              <p className="mt-1.5 text-[13px] whitespace-pre-wrap">{h.note}</p>
            </li>
          ))}
          {!data?.handovers.length && <li className="px-4 py-8 text-center text-[13px] text-ink-3">No notes yet.</li>}
        </ul>
      </Panel>
      <Panel title="Add daily note" bodyClassName="p-4 space-y-3">
        <Field label="Notes for the team">
          <Textarea rows={6} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Late arrivals, VIP notes, open complaints, cash issues…" />
        </Field>
        <Field label="Cash in drawer (₦)">
          <Input inputMode="numeric" value={cash} onChange={(e) => setCash(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Button
          variant="primary"
          className="w-full"
          disabled={note.trim().length < 3}
          onClick={async () => {
            const r = await run('entity.save', { entity: 'handover', data: { note: note.trim(), cashCounted: cash ? Number(cash) : undefined } })
            if (!r.ok) return toast.error('Not saved', r.error)
            toast.success('Daily note saved')
            setNote('')
            setCash('')
            reload()
          }}
        >
          Save note
        </Button>
      </Panel>
    </div>
  )
}
