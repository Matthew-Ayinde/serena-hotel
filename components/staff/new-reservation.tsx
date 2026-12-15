'use client'

import { Check, CircleAlert, CircleCheck, Search, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Button, Field, Input, Segmented, Select, Textarea, cn } from '@/components/ui'
import { findConflict, typeAvailability } from '@/lib/availability'
import { fmtDate, nightsBetween, shift } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { withTaxes } from '@/lib/pricing'
import { quoteStay } from '@/lib/rates'
import type { Guest, PayMethod, Reservation, Source } from '@/lib/types'
import { SOURCES } from '@/lib/types'
import { useDebounced, useLookups, useRateBook, useSortedRooms, useSortedTypes, useTaxes, useToday, useUser } from '@/lib/client/hooks'
import { query, useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { BlacklistMark, VipMark } from './status'

export interface NewResDefaults {
  roomId?: string
  checkIn?: string
  walkIn?: boolean
  typeId?: string
  checkOut?: string
  guest?: { firstName: string; lastName: string; phone: string; email?: string }
}

export function NewReservationModal({ open, onClose, defaults, onCreated }: { open: boolean; onClose: () => void; defaults?: NewResDefaults; onCreated?: (res: Reservation, checkInNow: boolean) => void }) {
  if (!open) return null
  return <Form key={JSON.stringify(defaults ?? {})} onClose={onClose} defaults={defaults ?? {}} onCreated={onCreated} />
}

function Form({ onClose, defaults, onCreated }: { onClose: () => void; defaults: NewResDefaults; onCreated?: (res: Reservation, checkInNow: boolean) => void }) {
  const today = useToday()
  const user = useUser()!
  const rooms = useSortedRooms()
  const types = useSortedTypes()
  const reservations = useHotel((s) => s.reservations)
  const plans = useHotel((s) => s.settings?.ratePlans ?? [])
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const book = useRateBook()
  const taxes = useTaxes()
  const walkIn = !!defaults.walkIn
  const presetRoom = defaults.roomId ? rooms.find((r) => r.id === defaults.roomId) : undefined

  const [mode, setMode] = useState<'new' | 'returning'>('new')
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<Guest[]>([])
  const [picked, setPicked] = useState<Guest | null>(null)
  const [g, setG] = useState({ firstName: defaults.guest?.firstName ?? '', lastName: defaults.guest?.lastName ?? '', phone: defaults.guest?.phone ?? '', email: defaults.guest?.email ?? '', nationality: 'Nigerian', company: '' })
  const initialIn = defaults.checkIn && defaults.checkIn >= today ? defaults.checkIn : today
  const [checkIn, setCheckIn] = useState(initialIn)
  const [checkOut, setCheckOut] = useState(defaults.checkOut ?? shift(initialIn, walkIn ? 1 : 2))
  const [adults, setAdults] = useState(walkIn ? 1 : 2)
  const [children, setChildren] = useState(0)
  const [typeId, setTypeId] = useState(presetRoom?.typeId ?? defaults.typeId ?? types[0]?.id ?? '')
  const [roomId, setRoomId] = useState(presetRoom?.id ?? '')
  const [plan, setPlan] = useState('RO')
  const [source, setSource] = useState<Source>(walkIn ? 'Walk-in' : 'Phone')
  const [eta, setEta] = useState(walkIn ? '' : '15:00')
  const [notes, setNotes] = useState('')
  const [manualRate, setManualRate] = useState('')
  const [deposit, setDeposit] = useState('')
  const [method, setMethod] = useState<PayMethod>('Cash')
  const [ref, setRef] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  const q = useDebounced(search, 250)
  useEffect(() => {
    if (mode !== 'returning') return
    let live = true
    query<{ guests: Guest[] }>({ type: 'guests', q, limit: 6 }).then((r) => live && r.ok && setResults(r.guests))
    return () => {
      live = false
    }
  }, [q, mode])

  const nights = nightsBetween(checkIn, checkOut)
  const type = types.find((t) => t.id === typeId)
  const room = rooms.find((r) => r.id === roomId)
  const clash = room ? findConflict(reservations, room.id, checkIn, checkOut) : undefined
  const left = nights > 0 && typeId ? typeAvailability(rooms, reservations, typeId, checkIn, checkOut) : 0
  const stay = useMemo(() => quoteStay(book, typeId, checkIn, checkOut, plan), [book, typeId, checkIn, checkOut, plan])
  const rate = manualRate ? Math.round(Number(manualRate)) || stay.average : stay.average
  const quote = withTaxes(rate * Math.max(nights, 0), taxes)
  const dep = Math.round(Number(deposit) || 0)

  const blacklisted = mode === 'returning' && picked?.blacklist
  const isManager = user.role === 'manager'

  let blocker: { title: string; text: string } | null = null
  if (nights < 1) blocker = { title: 'Cannot book', text: 'Check-out must be at least one night after check-in.' }
  else if (room?.hk === 'ooo') blocker = { title: 'Cannot book', text: `Room ${room.number} is out of order (${room.oooReason ?? 'maintenance'}).` }
  else if (clash) blocker = { title: 'Double booking prevented', text: `Room ${room!.number} is already booked for ${look.guestName(clash.guestId)} from ${fmtDate(clash.checkIn)} to ${fmtDate(clash.checkOut)}. Choose another room or change the dates.` }
  else if (left < 1) blocker = { title: 'Cannot book', text: `No ${type?.name ?? ''} rooms left for these dates.` }
  else if (blacklisted && !isManager) blocker = { title: 'Cannot book', text: `${picked!.firstName} ${picked!.lastName} is on the blacklist: ${picked!.blacklist!.reason}. Only a manager can accept this booking.` }
  else if (type && adults + children > type.capacity + 1) blocker = { title: 'Cannot book', text: `${type.name} sleeps up to ${type.capacity} guests.` }

  const warnings: string[] = []
  if (blacklisted && isManager) warnings.push(`Blacklisted guest: ${picked!.blacklist!.reason}. Booking as a manager override, which is logged.`)
  if (stay.closed.length) warnings.push(`${type?.name} is closed to new bookings on ${stay.closed.map((d) => fmtDate(d)).join(', ')}. Staff can still book, but online channels can't.`)
  if (stay.minStayViolated) warnings.push(`Minimum stay of ${stay.minStay} nights applies from ${fmtDate(checkIn)}. Online channels would refuse this booking.`)

  const guestErrors = mode === 'new' ? { firstName: !g.firstName.trim(), lastName: !g.lastName.trim(), phone: g.phone.replace(/\D/g, '').length < 7 } : { firstName: false, lastName: false, phone: false }
  const guestMissing = mode === 'returning' ? !picked : Object.values(guestErrors).some(Boolean)
  const invalid = !!blocker || guestMissing
  const checkInToday = checkIn === today
  const canCheckInNow = walkIn || checkInToday

  const roomLabel = (r: (typeof rooms)[number]) => {
    if (r.hk === 'ooo') return `${r.number} — out of order`
    const c = nights > 0 ? findConflict(reservations, r.id, checkIn, checkOut) : undefined
    if (c) return `${r.number} — booked (${look.guest(c.guestId)?.lastName ?? 'guest'})`
    if (r.hk === 'dirty') return `${r.number} — free, being cleaned`
    return `${r.number} — free`
  }

  const submit = async (checkInNow: boolean) => {
    setTried(true)
    if (invalid) return
    setBusy(true)
    const res = await run<{ reservation: Reservation }>('reservation.create', {
      guest: mode === 'returning' ? { id: picked!.id, firstName: picked!.firstName, lastName: picked!.lastName, phone: picked!.phone, email: picked!.email } : { ...g, company: g.company || undefined },
      typeId,
      roomId: roomId || null,
      checkIn,
      checkOut,
      adults,
      children,
      source,
      ratePlan: plan,
      rate: manualRate ? rate : undefined,
      eta: eta || undefined,
      notes: notes || undefined,
      payment: dep > 0 ? { method, amount: dep, ref: ref || undefined } : undefined,
    })
    setBusy(false)
    if (!res.ok) return toast.error('Booking not saved', res.error)
    const email = mode === 'returning' ? picked!.email : g.email
    toast.success(`Reservation ${res.reservation.code} created`, email && email.includes('@') ? 'Confirmation emailed to the guest.' : undefined)
    onCreated?.(res.reservation, checkInNow)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={walkIn ? 'Walk-in guest' : 'New reservation'}
      description={walkIn ? 'Register the guest, assign a room and check them in straight away.' : 'Phone, email, agent or corporate booking. Availability is checked as you type.'}
      footer={
        <>
          <div className="mr-auto text-xs text-ink-3">
            {nights > 0 ? `${plural(nights, 'night')} · ${naira(quote.total)} incl. service charge and VAT` : ''}
          </div>
          <Button onClick={onClose}>Cancel</Button>
          {canCheckInNow ? (
            <>
              {!walkIn && (
                <Button disabled={busy || (tried && invalid)} onClick={() => submit(false)}>
                  Save booking
                </Button>
              )}
              <Button variant="primary" loading={busy} disabled={tried && invalid || !roomId} onClick={() => submit(true)}>
                Save and check in
              </Button>
            </>
          ) : (
            <Button variant="primary" loading={busy} disabled={tried && invalid} onClick={() => submit(false)}>
              Create reservation
            </Button>
          )}
        </>
      }
    >
      <div className="grid-cols-1 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Guest</h3>
              <Segmented
                value={mode}
                onChange={(v) => {
                  setMode(v)
                  setPicked(null)
                }}
                items={[{ value: 'new', label: 'New guest' }, { value: 'returning', label: 'Returning guest' }]}
              />
            </div>
            {mode === 'returning' ? (
              <div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
                  <Input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, phone, email or company" className="pl-8" />
                </div>
                <div className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
                  {results.length ? (
                    results.map((x) => (
                      <button key={x.id} type="button" onClick={() => setPicked(x)} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-sunken', picked?.id === x.id && 'bg-gold-soft/60')}>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium">
                            {x.firstName} {x.lastName} {x.vip && <VipMark />} {x.blacklist && <BlacklistMark reason={x.blacklist.reason} />}
                          </span>
                          <span className="block truncate text-xs text-ink-3">{x.company || x.phone} · {plural(x.stays, 'stay')}</span>
                        </span>
                        {picked?.id === x.id && <Check className="size-4 text-gold-ink" />}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-4 text-center text-xs text-ink-3">No guest found. Switch to “New guest”.</div>
                  )}
                </div>
                {tried && !picked && <p className="mt-1 text-xs text-danger">Select a guest profile.</p>}
              </div>
            ) : (
              <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
                <Field label="First name" error={tried && guestErrors.firstName ? 'Required' : undefined}>
                  <Input value={g.firstName} onChange={(e) => setG({ ...g, firstName: e.target.value })} autoComplete="off" />
                </Field>
                <Field label="Last name" error={tried && guestErrors.lastName ? 'Required' : undefined}>
                  <Input value={g.lastName} onChange={(e) => setG({ ...g, lastName: e.target.value })} autoComplete="off" />
                </Field>
                <Field label="Phone (WhatsApp)" error={tried && guestErrors.phone ? 'Enter a phone number' : undefined}>
                  <Input type="tel" value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} placeholder="+234 …" />
                </Field>
                <Field label="Email" hint="For the confirmation and invoice">
                  <Input type="email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} />
                </Field>
                <Field label="Nationality">
                  <Input value={g.nationality} onChange={(e) => setG({ ...g, nationality: e.target.value })} />
                </Field>
                <Field label="Company (optional)">
                  <Input value={g.company} onChange={(e) => setG({ ...g, company: e.target.value })} />
                </Field>
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-3 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Stay</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Check-in">
                <Input
                  type="date"
                  min={today}
                  value={checkIn}
                  disabled={walkIn}
                  onChange={(e) => {
                    const v = e.target.value
                    setCheckIn(v)
                    if (checkOut <= v) setCheckOut(shift(v, 1))
                  }}
                />
              </Field>
              <Field label="Check-out" hint={nights > 0 ? plural(nights, 'night') : undefined}>
                <Input type="date" min={shift(checkIn, 1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
              </Field>
              <Field label="Adults">
                <Select value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Children">
                <Select value={children} onChange={(e) => setChildren(Number(e.target.value))}>
                  {[0, 1, 2, 3].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid-cols-1 mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="Room type">
                <Select
                  value={typeId}
                  onChange={(e) => {
                    setTypeId(e.target.value)
                    setRoomId('')
                  }}
                >
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · from {naira(t.rate)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Room" hint={!roomId && nights > 0 ? `${plural(Math.max(left, 0), `${type?.name ?? ''} room`)} free — assign later` : undefined}>
                <Select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                  <option value="">{walkIn ? 'Select a room' : 'Assign later'}</option>
                  {rooms
                    .filter((r) => r.typeId === typeId)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {roomLabel(r)}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Rate plan">
                <Select value={plan} onChange={(e) => setPlan(e.target.value)}>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {blocker ? (
              <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <div>
                  <div className="font-medium">{blocker.title}</div>
                  <div className="opacity-90">{blocker.text}</div>
                </div>
              </div>
            ) : (
              nights > 0 && (
                <div className="mt-3 flex items-center gap-2 text-[13px] text-ok">
                  <CircleCheck className="size-4" />
                  {room ? `Room ${room.number} is free for ${fmtDate(checkIn)} – ${fmtDate(checkOut)}.` : `${type?.name} available for these dates.`}
                </div>
              )
            )}
            {warnings.map((w) => (
              <div key={w} className="mt-2 flex items-start gap-2.5 rounded-lg border border-warn/25 bg-warn-soft px-3 py-2 text-[13px] text-warn">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                {w}
              </div>
            ))}
          </section>

          <section>
            <h3 className="mb-3 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Booking details</h3>
            <div className="grid-cols-1 grid gap-3 sm:grid-cols-3">
              <Field label="Source">
                <Select value={source} onChange={(e) => setSource(e.target.value as Source)} disabled={walkIn}>
                  {SOURCES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </Field>
              {!walkIn && (
                <Field label="Expected arrival">
                  <Input type="time" value={eta} onChange={(e) => setEta(e.target.value)} />
                </Field>
              )}
              <Field label="Agreed rate (optional)" hint="Overrides the rate calendar">
                <Input inputMode="numeric" value={manualRate} onChange={(e) => setManualRate(e.target.value.replace(/\D/g, ''))} placeholder={naira(stay.average)} />
              </Field>
            </div>
            <Field label="Notes" className="mt-3">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Requests, billing instructions…" />
            </Field>
          </section>
        </div>

        <aside className="h-fit rounded-xl border border-line bg-sunken p-4 lg:sticky lg:top-0">
          <div className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Price</div>
          <dl className="mt-2 text-[13px]">
            <div className="flex justify-between py-1">
              <dt className="text-ink-2">{stay.varies && !manualRate ? `${plural(nights, 'night')} · avg ${naira(rate)}` : `${naira(rate)} × ${plural(Math.max(nights, 0), 'night')}`}</dt>
              <dd className="num">{naira(rate * Math.max(nights, 0))}</dd>
            </div>
            {stay.varies && !manualRate && (
              <div className="mb-1 space-y-0.5 border-l-2 border-line pl-2.5 text-xs text-ink-3">
                {stay.nights.map((n) => (
                  <div key={n.date} className="flex justify-between gap-2">
                    <span className="truncate">
                      {fmtDate(n.date, 'EEE d MMM')}
                      {n.season ? ` · ${n.season.name}` : n.weekend ? ' · weekend' : ''}
                      {n.override ? ' · special rate' : ''}
                    </span>
                    <span className="num">{naira(n.planPrice)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between py-1">
              <dt className="text-ink-2">Service charge {Math.round(taxes.serviceRate * 100)}%</dt>
              <dd className="num">{naira(quote.service)}</dd>
            </div>
            <div className="flex justify-between py-1">
              <dt className="text-ink-2">VAT {(taxes.vatRate * 100).toFixed(1).replace(/\.0$/, '')}%</dt>
              <dd className="num">{naira(quote.vat)}</dd>
            </div>
            <div className="mt-1 flex justify-between border-t border-line-strong pt-2 font-semibold">
              <dt>Total</dt>
              <dd className="num">{naira(quote.total)}</dd>
            </div>
          </dl>
          <div className="mt-4 space-y-3">
            <Field label="Payment received" hint={dep > 0 ? (dep >= quote.total ? 'Paid in full' : `Balance due: ${naira(Math.max(0, quote.total - dep))}`) : 'Bookings are guaranteed once paid. Leave empty if unpaid'}>
              <div className="flex gap-2">
                <Input inputMode="numeric" value={deposit} onChange={(e) => setDeposit(e.target.value.replace(/\D/g, ''))} placeholder="₦0" />
                <Button size="md" onClick={() => setDeposit(String(quote.total))}>
                  Full
                </Button>
              </div>
            </Field>
            {dep > 0 && (
              <>
                <Field label="Method">
                  <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                    {(['Cash', 'Card', 'Bank transfer', 'Mobile money'] as PayMethod[]).map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </Select>
                </Field>
                {method !== 'Cash' && (
                  <Field label="Reference">
                    <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transfer or POS ref." />
                  </Field>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </Modal>
  )
}
