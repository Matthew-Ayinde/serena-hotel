'use client'

import { ChevronLeft, ChevronRight, Crown, Plus, Users } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Field, Input, PageHeader, Segmented, Select, Spinner, Table, Td, Th, cn } from '@/components/ui'
import { occupiedOn, sellableCount, typeAvailability } from '@/lib/availability'
import { dateRange, fmtDate, isWeekend, nightsBetween, shift } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import type { Guest, Reservation, Room, WaitlistEntry } from '@/lib/types'
import { useHotelProfile, useLookups, useQuery, useSortedRooms, useSortedTypes, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { NewReservationModal, type NewResDefaults } from '../new-reservation'
import { ReservationDrawer } from '../reservation-drawer'

const COL = 72
const DAYS = 14
const ROOM_COL = 150

export default function Reservations() {
  const params = useSearchParams()
  const today = useToday()
  const hotel = useHotelProfile()
  const rooms = useSortedRooms()
  const types = useSortedTypes()
  const local = useHotel((s) => s.reservations)
  const run = useHotel((s) => s.run)
  const baseLook = useLookups()
  const [start, setStart] = useState(() => shift(today, -2))
  // Devices keep the next 60 days; further ahead (or further back), the calendar asks the server.
  const outside = shift(start, DAYS) > shift(today, 58) || start < shift(today, -7)
  const remote = useQuery<{ reservations: Reservation[]; guests: Guest[] }>(outside ? { type: 'calendar', from: start, to: shift(start, DAYS) } : null)
  const reservations = useMemo(() => {
    if (!outside || !remote.data) return local
    const map = new Map(local.map((r) => [r.id, r]))
    for (const r of remote.data.reservations) map.set(r.id, r)
    return [...map.values()]
  }, [local, outside, remote.data])
  const look = useMemo(() => {
    const extra = new Map((remote.data?.guests ?? []).map((g) => [g.id, g]))
    return { ...baseLook, guest: (id: string) => baseLook.guest(id) ?? extra.get(id), guestName: (id: string) => { const g = baseLook.guest(id) ?? extra.get(id); return g ? `${g.firstName} ${g.lastName}` : 'Guest' } }
  }, [baseLook, remote.data])
  const [filter, setFilter] = useState<string>('all')
  const [drawer, setDrawer] = useState<string | null>(params.get('open'))
  const [newRes, setNewRes] = useState<NewResDefaults | null>(null)
  const [group, setGroup] = useState(false)
  const [waitlist, setWaitlist] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const [allUnassigned, setAllUnassigned] = useState(false)
  const drag = useRef<{ id: string; offset: number } | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [hover, setHover] = useState<{ row: string; idx: number } | null>(null)

  const days = useMemo(() => dateRange(start, DAYS), [start])
  const end = days[DAYS - 1]!
  const sellable = sellableCount(rooms)
  const visible = useMemo(() => reservations.filter((r) => r.status !== 'cancelled' && r.status !== 'no_show' && r.checkIn <= shift(end, 1) && r.checkOut >= start), [reservations, start, end])
  const byRoom = useMemo(() => {
    const m = new Map<string, Reservation[]>()
    for (const r of visible) if (r.roomId) m.set(r.roomId, [...(m.get(r.roomId) ?? []), r])
    return m
  }, [visible])
  const unassigned = visible.filter((r) => !r.roomId && r.status === 'confirmed')
  const occupancy = useMemo(() => days.map((d) => occupiedOn(reservations, d)), [days, reservations])
  const shownTypes = filter === 'all' ? types : types.filter((t) => t.id === filter)

  const dayIndexAt = (e: DragEvent | React.MouseEvent, el: HTMLElement) => Math.floor((e.clientX - el.getBoundingClientRect().left) / COL)

  const onDrop = async (e: DragEvent<HTMLDivElement>, room: Room) => {
    e.preventDefault()
    setHover(null)
    const d = drag.current
    drag.current = null
    setDragging(null)
    if (!d) return
    const res = reservations.find((r) => r.id === d.id)
    if (!res) return
    const idx = dayIndexAt(e, e.currentTarget)
    const newIn = res.status === 'checked_in' ? res.checkIn : shift(days[Math.max(0, Math.min(DAYS - 1, idx))]!, -d.offset)
    if (newIn === res.checkIn && room.id === res.roomId) return
    setMoving(res.id)
    const r = await run<{ message: string }>('reservation.move', { id: res.id, roomId: room.id, checkIn: newIn !== res.checkIn ? newIn : undefined }).finally(() => setMoving(null))
    if (!r.ok) {
      setFlash(room.id)
      setTimeout(() => setFlash(null), 1900)
      return toast.error('Move blocked', r.error)
    }
    toast.success('Reservation updated', r.message)
  }

  const bar = (r: Reservation) => {
    const startIdx = nightsBetween(start, r.checkIn)
    const endIdx = nightsBetween(start, r.checkOut)
    if (endIdx < 0 || startIdx > DAYS) return null
    const left = Math.max((startIdx + 0.5) * COL, 0)
    const right = Math.min((endIdx + 0.5) * COL, DAYS * COL)
    const g = look.guest(r.guestId)
    const label = g ? `${g.lastName}, ${g.firstName[0]}.` : 'Guest'
    const n = nightsBetween(r.checkIn, r.checkOut)
    const draggable = r.status === 'confirmed' || r.status === 'checked_in'
    return (
      <button
        key={r.id}
        type="button"
        draggable={draggable && !moving}
        disabled={moving === r.id}
        aria-busy={moving === r.id}
        onDragStart={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const clipped = Math.max(0, -Math.floor(startIdx + 0.5))
          drag.current = { id: r.id, offset: Math.floor((e.clientX - rect.left) / COL + clipped + 0.5) }
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', r.id)
          setDragging(r.id)
        }}
        onDragEnd={() => {
          setDragging(null)
          setHover(null)
        }}
        onClick={(e) => {
          e.stopPropagation()
          setDrawer(r.id)
        }}
        title={`${r.code} · ${label} · ${fmtDate(r.checkIn)} – ${fmtDate(r.checkOut)} · ${r.source}`}
        style={{ left: left + 2, width: Math.max(right - left - 4, 18) }}
        className={cn(
          'absolute top-1.5 bottom-1.5 z-10 flex items-center gap-1 overflow-hidden rounded-md px-2 text-xs font-medium whitespace-nowrap shadow-[0_1px_0_rgba(0,0,0,0.06)] transition-opacity',
          r.status === 'checked_in' && 'bg-ink text-canvas',
          r.status === 'confirmed' && 'border border-gold-line bg-gold-soft text-gold-ink',
          r.status === 'checked_out' && 'bg-sunken text-ink-3 ring-1 ring-line',
          draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
          dragging === r.id && 'opacity-40',
        )}
      >
        {g?.vip && <Crown className={cn('size-3 shrink-0', r.status === 'checked_in' ? 'text-gold' : '')} />}
        {moving === r.id && <Spinner className="shrink-0" />}
        <span className="truncate">{label}</span>
        <span className="ml-auto shrink-0 opacity-60">{n}n</span>
      </button>
    )
  }

  const rowGrid = (room: Room | null) => {
    const ooo = room?.hk === 'ooo'
    return (
      <div
        className={cn('relative h-11 border-b border-line', flash === room?.id && 'animate-flash', ooo && 'hatch')}
        style={{
          width: COL * DAYS,
          backgroundImage: ooo ? undefined : `repeating-linear-gradient(90deg, transparent 0 ${COL - 1}px, var(--line) ${COL - 1}px ${COL}px)`,
        }}
        onClick={(e) => {
          if (!room || ooo) return
          const idx = dayIndexAt(e, e.currentTarget)
          const d = days[idx]
          if (d && d >= today) setNewRes({ roomId: room.id, checkIn: d })
        }}
        onDragOver={(e) => {
          if (!room) return
          e.preventDefault()
          const idx = dayIndexAt(e, e.currentTarget)
          if (hover?.row !== room.id || hover.idx !== idx) setHover({ row: room.id, idx })
        }}
        onDragLeave={() => setHover(null)}
        onDrop={(e) => room && onDrop(e, room)}
      >
        {hover?.row === room?.id && <div className="pointer-events-none absolute inset-y-0 bg-gold/15" style={{ left: hover!.idx * COL, width: COL }} />}
        {ooo ? <div className="absolute inset-0 flex items-center px-3 text-xs font-medium text-danger">Out of order · {room!.oooReason}</div> : null}
        {room ? (byRoom.get(room.id) ?? []).map(bar) : null}
      </div>
    )
  }

  const todayIdx = days.indexOf(today)

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Reservations"
        description="Drag a booking to move it to another room or other dates. Click an empty cell to create a booking."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5">
              <button type="button" aria-label="Previous week" onClick={() => setStart(shift(start, -7))} className="rounded-md p-1.5 hover:bg-sunken">
                <ChevronLeft className="size-4" />
              </button>
              <button type="button" onClick={() => setStart(shift(today, -2))} className="rounded-md px-3 text-xs font-medium hover:bg-sunken">
                Today
              </button>
              <button type="button" aria-label="Next week" onClick={() => setStart(shift(start, 7))} className="rounded-md p-1.5 hover:bg-sunken">
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className="w-40" aria-label="Jump to date" />
            <Button onClick={() => setWaitlist(true)}>Waitlist</Button>
            <Button onClick={() => setGroup(true)}>
              <Users className="size-4" /> Group block
            </Button>
            <Button variant="primary" onClick={() => setNewRes({})}>
              <Plus className="size-4" /> New reservation
            </Button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-2">
        <span className="font-medium text-ink">
          {fmtDate(start, 'd MMM')} – {fmtDate(end, 'd MMM yyyy')}
        </span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm bg-ink" />In house</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm border border-gold-line bg-gold-soft" />Confirmed</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm bg-sunken ring-1 ring-line" />Checked out</span>
        <span className="inline-flex items-center gap-1.5"><span className="hatch h-3 w-5 rounded-sm ring-1 ring-line" />Out of order</span>
        <span className="inline-flex items-center gap-1.5"><Crown className="size-3" />VIP</span>
        <Segmented className="ml-auto" value={filter} onChange={setFilter} items={[{ value: 'all', label: 'All rooms' }, ...types.map((t) => ({ value: t.id, label: t.name.replace(' Room', '') }))]} />
      </div>

      <div className="scroll-thin overflow-x-auto rounded-card border border-line bg-surface">
        <div className="relative select-none" style={{ width: ROOM_COL + COL * DAYS }}>
          <div className="sticky top-0 z-20 flex border-b border-line bg-surface">
            <div className="sticky left-0 z-30 flex shrink-0 items-end border-r border-line bg-surface px-3 pb-2 text-[11px] font-semibold tracking-[0.06em] text-ink-3 uppercase" style={{ width: ROOM_COL }}>
              Room
            </div>
            {days.map((d, i) => (
              <div key={d} title={`${occupancy[i]} of ${sellable} rooms sold`} className={cn('shrink-0 border-r border-line px-2 py-2 text-center', d === today ? 'bg-gold-soft' : isWeekend(d) && 'bg-sunken')} style={{ width: COL }}>
                <div className="text-[10px] font-semibold tracking-wide text-ink-3 uppercase">{fmtDate(d, 'EEE')}</div>
                <div className={cn('num text-[15px] font-semibold', d === today && 'text-gold-ink')}>{fmtDate(d, 'd')}</div>
                <div className="num text-[10px] text-ink-3">{sellable ? Math.round((occupancy[i]! / sellable) * 100) : 0}%</div>
              </div>
            ))}
          </div>

          {todayIdx >= 0 && <div className="pointer-events-none absolute top-0 bottom-0 z-[5] w-px bg-gold" style={{ left: ROOM_COL + (todayIdx + 0.5) * COL }} />}

          {unassigned.length > 0 && (
            <>
              <div className="flex border-b border-line bg-warn-soft">
                <div className="sticky left-0 z-10 shrink-0 px-3 py-2 text-xs font-semibold text-warn" style={{ width: ROOM_COL + COL * DAYS }}>
                  Unassigned · {plural(unassigned.length, 'booking')} waiting for a room — drag onto a room
                  {unassigned.length > 5 && (
                    <button type="button" onClick={() => setAllUnassigned(!allUnassigned)} className="ml-3 underline underline-offset-2">
                      {allUnassigned ? 'Show fewer' : `Show all ${unassigned.length}`}
                    </button>
                  )}
                </div>
              </div>
              {[...unassigned].sort((a, b) => a.checkIn.localeCompare(b.checkIn)).slice(0, allUnassigned ? undefined : 5).map((r) => (
                <div key={r.id} className="flex">
                  <div className="sticky left-0 z-10 flex h-11 shrink-0 flex-col justify-center border-r border-b border-line bg-surface px-3" style={{ width: ROOM_COL }}>
                    <span className="text-xs font-medium text-warn">Unassigned</span>
                    <span className="truncate text-[11px] text-ink-3">{look.typeName(r.typeId)}</span>
                  </div>
                  <div className="relative h-11 border-b border-line" style={{ width: COL * DAYS, backgroundImage: `repeating-linear-gradient(90deg, transparent 0 ${COL - 1}px, var(--line) ${COL - 1}px ${COL}px)` }}>
                    {bar(r)}
                  </div>
                </div>
              ))}
            </>
          )}

          {shownTypes.map((t) => {
            const typeRooms = rooms.filter((r) => r.typeId === t.id)
            return (
              <div key={t.id}>
                <div className="flex border-b border-line bg-sunken">
                  <div className="sticky left-0 z-10 flex shrink-0 items-baseline gap-2 px-3 py-2" style={{ width: ROOM_COL + COL * DAYS }}>
                    <span className="text-xs font-semibold">{t.name}</span>
                    <span className="text-[11px] text-ink-3">
                      {plural(typeRooms.length, 'room')} · base rate {naira(t.rate)} · {typeAvailability(rooms, reservations, t.id, today, shift(today, 1))} free tonight
                    </span>
                  </div>
                </div>
                {typeRooms.map((room) => (
                  <div key={room.id} className="flex">
                    <div className="sticky left-0 z-10 flex h-11 shrink-0 flex-col justify-center border-r border-b border-line bg-surface px-3" style={{ width: ROOM_COL }}>
                      <span className="num text-[13px] font-semibold">{room.number}</span>
                      <span className={cn('text-[11px]', room.hk === 'ooo' ? 'text-danger' : room.hk === 'dirty' ? 'text-warn' : 'text-ink-3')}>
                        {room.hk === 'ooo' ? 'Out of order' : room.hk === 'dirty' ? 'Dirty' : room.hk === 'inspected' ? 'Inspected' : 'Clean'}
                      </span>
                    </div>
                    {rowGrid(room)}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <p className="mt-3 text-xs text-ink-3">
        Percentages show rooms sold per night. Bars start at check-in ({hotel.checkInTime}) and end at check-out ({hotel.checkOutTime}), so a departure and an arrival can share a day.
      </p>

      <ReservationDrawer resId={drawer} onClose={() => setDrawer(null)} />
      <NewReservationModal open={!!newRes} defaults={newRes ?? undefined} onClose={() => setNewRes(null)} />
      {group && <GroupModal onClose={() => setGroup(false)} />}
      {waitlist && <WaitlistModal onClose={() => setWaitlist(false)} onBook={(d) => { setWaitlist(false); setNewRes(d) }} />}
    </div>
  )
}

function GroupModal({ onClose }: { onClose: () => void }) {
  const today = useToday()
  const types = useSortedTypes()
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ name: '', contact: '', phone: '', email: '', checkIn: shift(today, 14), checkOut: shift(today, 16), cutoff: shift(today, 7) })
  const [rooms, setRooms] = useState('3')
  const defaults = (type = types[0]) => ({ typeId: type?.id ?? '', rate: String(Math.round((type?.rate ?? 0) * 0.85)) })
  const [rows, setRows] = useState(() => Array.from({ length: 60 }, () => ({ ...defaults(), guestName: '' })))
  const count = Number(rooms)
  const active = count >= 2 && count <= 60 ? rows.slice(0, count) : []
  const allocations = active.map(row => ({ ...row, rate: Number(row.rate) }))
  function updateRoom(index: number, patch: Partial<typeof rows[number]>) {
    setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row))
  }
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Create a group block"
      description="Holds rooms for a wedding, conference or tour. Rooms stay unassigned until the rooming list arrives; unused rooms can be released at the cut-off."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={f.name.trim().length < 2 || f.contact.trim().length < 2 || !active.length ||
              !f.cutoff || f.checkIn < today || f.checkOut <= f.checkIn ||
              allocations.some(a => !a.typeId || !Number.isSafeInteger(a.rate) || a.rate <= 0)}
            onClick={async () => {
              setBusy(true)
              const r = await run('group.create', { ...f, allocations })
              setBusy(false)
              if (!r.ok) return toast.error('Group not created', r.error)
              toast.success(`${f.name} blocked`, `${count} rooms held in the Unassigned lane.`)
              onClose()
            }}
          >
            Block rooms
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Group name" className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Okafor–Bello wedding party" />
        </Field>
        <Field label="Contact person">
          <Input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone">
            <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
        </div>
        <Field label="Check-in">
          <Input type="date" min={today} value={f.checkIn} onChange={(e) => setF({ ...f, checkIn: e.target.value })} />
        </Field>
        <Field label="Check-out">
          <Input type="date" min={shift(f.checkIn || today, 1)} value={f.checkOut} onChange={(e) => setF({ ...f, checkOut: e.target.value })} />
        </Field>
        <Field label="Rooming list cut-off">
          <Input type="date" value={f.cutoff} onChange={(e) => setF({ ...f, cutoff: e.target.value })} />
        </Field>
        <Field label="Rooms (2–60)">
          <Input inputMode="numeric" maxLength={2} value={rooms} onChange={e => setRooms(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <div className="space-y-3 sm:col-span-2">
          <p className="text-sm text-ink-3">Choose one room per guest. Leave the name blank to hold a room under the group contact.</p>
          {active.map((room, i) => (
            <div key={i} className="grid gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_1fr_0.65fr]">
              <Field label={`Guest ${i + 1} (optional)`}>
                <Input placeholder="Full name" maxLength={100} value={room.guestName} onChange={e => updateRoom(i, { guestName: e.target.value })} />
              </Field>
              <Field label="Room type">
                <Select aria-label={`Guest ${i + 1} room type`} value={room.typeId} onChange={e => updateRoom(i, defaults(types.find(t => t.id === e.target.value)))}>
                  {types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </Field>
              <Field label="Nightly rate (₦)">
                <Input aria-label={`Guest ${i + 1} nightly rate`} inputMode="numeric" value={room.rate} onChange={e => updateRoom(i, { rate: e.target.value.replace(/\D/g, '') })} />
              </Field>
            </div>
          ))}
          {active.length > 0 && <p className="text-right font-medium">Group total per night · {naira(allocations.reduce((sum, a) => sum + a.rate, 0))}</p>}
        </div>
      </div>
    </Modal>
  )
}

function WaitlistModal({ onClose, onBook }: { onClose: () => void; onBook: (d: NewResDefaults) => void }) {
  const today = useToday()
  const list = useHotel((s) => s.waitlist)
  const types = useSortedTypes()
  const rooms = useSortedRooms()
  const reservations = useHotel((s) => s.reservations)
  const run = useHotel((s) => s.run)
  const look = useLookups()

  const [f, setF] = useState({ name: '', phone: '', email: '', typeId: types[0]?.id ?? '', checkIn: shift(today, 1), checkOut: shift(today, 3), adults: 2, note: '' })
  const save = async (e: Partial<WaitlistEntry> & { id?: string }) => {
    const { id, createdAt, ...data } = e as WaitlistEntry
    void createdAt
    const r = await run('entity.save', { entity: 'waitlist', id, data })
    if (!r.ok) toast.error('Not saved', r.error)
    return r.ok
  }
  return (
    <Modal open onClose={onClose} size="lg" title="Waitlist" description="Guests waiting for a sold-out date. The list shows when a room has opened up.">
      <Table minWidth={620}>
        <thead>
          <tr>
            <Th>Guest</Th>
            <Th>Dates</Th>
            <Th>Room type</Th>
            <Th>Now</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {list.map((w) => {
            const free = typeAvailability(rooms, reservations, w.typeId, w.checkIn, w.checkOut)
            return (
              <tr key={w.id}>
                <Td>
                  <div className="font-medium">{w.name}</div>
                  <div className="text-xs text-ink-3">{w.phone}</div>
                </Td>
                <Td className="whitespace-nowrap">
                  {fmtDate(w.checkIn)} – {fmtDate(w.checkOut)}
                </Td>
                <Td>{look.typeName(w.typeId)}</Td>
                <Td>{free > 0 ? <Badge tone="ok">{free} free</Badge> : <Badge>Full</Badge>}</Td>
                <Td className="text-right whitespace-nowrap">
                  {free > 0 && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={async () => {
                        await save({ ...w, status: 'booked' })
                        const [first, ...rest] = w.name.split(' ')
                        onBook({ typeId: w.typeId, checkIn: w.checkIn, checkOut: w.checkOut, guest: { firstName: first ?? '', lastName: rest.join(' '), phone: w.phone, email: w.email } })
                      }}
                    >
                      Book
                    </Button>
                  )}{' '}
                  <Button size="sm" variant="ghost" onClick={() => save({ ...w, status: 'closed' })}>
                    Remove
                  </Button>
                </Td>
              </tr>
            )
          })}
          {!list.length && (
            <tr>
              <Td colSpan={5} className="py-8 text-center text-ink-3">
                Nobody is waiting.
              </Td>
            </tr>
          )}
        </tbody>
      </Table>
      <div className="mt-5 rounded-xl border border-line bg-sunken p-4">
        <div className="mb-3 text-[13px] font-medium">Add to the waitlist</div>
        <div className="grid-cols-1 grid gap-3 sm:grid-cols-3">
          <Field label="Name">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Phone">
            <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field label="Room type">
            <Select value={f.typeId} onChange={(e) => setF({ ...f, typeId: e.target.value })}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Check-in">
            <Input type="date" min={today} value={f.checkIn} onChange={(e) => setF({ ...f, checkIn: e.target.value })} />
          </Field>
          <Field label="Check-out">
            <Input type="date" min={shift(f.checkIn, 1)} value={f.checkOut} onChange={(e) => setF({ ...f, checkOut: e.target.value })} />
          </Field>
          <div className="flex items-end">
            <Button
              variant="primary"
              className="w-full"
              disabled={!f.name || !f.phone}
              onClick={async () => {
                if (await save({ ...f, email: f.email || undefined, note: f.note || undefined, status: 'waiting' })) {
                  toast.success(`${f.name} added to the waitlist`)
                  setF({ ...f, name: '', phone: '' })
                }
              }}
            >
              Add
            </Button>
          </div>
        </div>
      </div>

    </Modal>
  )
}
