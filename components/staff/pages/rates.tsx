'use client'

import { CalendarRangeIcon, ChevronLeft, ChevronRight, Lock, Plus, SlidersHorizontal, TicketPercentIcon, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { ActionButton, Badge, Button, Checkbox, Field, Input, Panel, PageHeader, Select, Table, Tabs, Td, Textarea, Th, cn } from '@/components/ui'
import { typeAvailability } from '@/lib/availability'
import { dateRange, fmtDate, shift, weekday } from '@/lib/dates'
import { naira } from '@/lib/format'
import { planPrice, priceFor } from '@/lib/rates'
import type { RatePlanDef, Room, RoomType } from '@/lib/types'
import { useRateBook, useSortedRooms, useSortedTypes, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

type Tab = 'calendar' | 'types' | 'rooms' | 'seasons' | 'plans' | 'promos'
const k = (n: number) => `${n % 1000 === 0 ? n / 1000 : (n / 1000).toFixed(1)}k`

export default function Rates() {
  const [tab, setTab] = useState<Tab>('calendar')
  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader title="Rooms & rates" description="Prices, restrictions, rooms and offers. Changes apply straight away to the booking website and to new bookings at the front desk." />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'calendar', label: 'Rate calendar' }, { value: 'types', label: 'Room types' }, { value: 'rooms', label: 'Rooms' }, { value: 'seasons', label: 'Seasons & weekends' }, { value: 'plans', label: 'Rate plans' }, { value: 'promos', label: 'Promo codes' }]} />
      <div className="mt-5">
        {tab === 'calendar' && <Calendar />}
        {tab === 'types' && <Types />}
        {tab === 'rooms' && <Rooms />}
        {tab === 'seasons' && <Seasons />}
        {tab === 'plans' && <Plans />}
        {tab === 'promos' && <Promos />}
      </div>
    </div>
  )
}

function Calendar() {
  const today = useToday()
  const types = useSortedTypes()
  const rooms = useSortedRooms()
  const reservations = useHotel((s) => s.reservations)
  const book = useRateBook()
  const [start, setStart] = useState(today)
  const [cell, setCell] = useState<{ typeId: string; date: string } | null>(null)
  const [bulk, setBulk] = useState(false)
  const days = dateRange(start, 14)
  return (
    <Panel
      title={`${fmtDate(start, 'd MMM')} – ${fmtDate(days[13]!, 'd MMM yyyy')}`}
      actions={
        <>
          <span className="hidden items-center gap-3 text-xs text-ink-2 lg:flex">
            <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-gold-soft ring-1 ring-gold-line" />Season</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-gold" />Special rate</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-danger-soft" />Closed to new bookings</span>
          </span>
          <div className="inline-flex rounded-lg border border-line-strong bg-surface p-0.5">
            <button type="button" aria-label="Previous week" disabled={start <= today} onClick={() => setStart(shift(start, -7) < today ? today : shift(start, -7))} className="rounded-md p-1.5 hover:bg-sunken disabled:opacity-30">
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" onClick={() => setStart(today)} className="rounded-md px-3 text-xs font-medium hover:bg-sunken">
              Today
            </button>
            <button type="button" aria-label="Next week" onClick={() => setStart(shift(start, 7))} className="rounded-md p-1.5 hover:bg-sunken">
              <ChevronRight className="size-4" />
            </button>
          </div>
          <Button size="sm" variant="primary" onClick={() => setBulk(true)}>
            <SlidersHorizontal className="size-3.5" /> Bulk update
          </Button>
        </>
      }
    >
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full border-collapse text-[13px]" style={{ minWidth: 1150 }}>
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-44 border-b border-line bg-sunken px-3 py-2 text-left text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Room type</th>
              {days.map((d) => {
                const p = priceFor(book, types[0]?.id ?? '', d)
                return (
                  <th key={d} className={cn('border-b border-l border-line px-1 py-2 text-center font-normal', p.weekend ? 'bg-sunken' : 'bg-surface')}>
                    <div className="text-[10px] font-semibold tracking-wide text-ink-3 uppercase">{fmtDate(d, 'EEE')}</div>
                    <div className="text-xs font-medium">{fmtDate(d, 'd MMM')}</div>
                    <div className="h-3.5 truncate text-[10px] text-gold-ink">{p.season?.name ?? ''}</div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id}>
                <td className="sticky left-0 z-10 border-b border-line bg-surface px-3 py-2">
                  <div className="font-medium">{t.name}</div>
                  <div className="text-xs text-ink-3">Base {naira(t.rate)}</div>
                </td>
                {days.map((d) => {
                  const p = priceFor(book, t.id, d)
                  const left = typeAvailability(rooms, reservations, t.id, d, shift(d, 1))
                  return (
                    <td key={d} className="border-b border-l border-line p-0">
                      <button
                        type="button"
                        onClick={() => setCell({ typeId: t.id, date: d })}
                        title={`${t.name} · ${fmtDate(d, 'EEE d MMM')} · ${naira(p.price)}${p.override ? ' (special rate)' : ''}${p.stopSell ? ' · closed' : ''}${p.minStay > 1 ? ` · min ${p.minStay} nights` : ''} · ${left} left`}
                        className={cn('relative flex h-16 w-full flex-col items-center justify-center px-1 hover:ring-2 hover:ring-gold/40 hover:ring-inset', p.stopSell ? 'bg-danger-soft/70' : p.season ? 'bg-gold-soft/60' : p.weekend ? 'bg-sunken' : '')}
                      >
                        {p.override && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-gold" />}
                        <span className={cn('num font-semibold', p.stopSell && 'line-through opacity-60')}>{k(p.price)}</span>
                        <span className={cn('num text-[10.5px]', left <= 1 ? 'text-danger' : 'text-ink-3')}>{left} left</span>
                        {p.stopSell ? <span className="text-[10px] font-semibold text-danger">Closed</span> : p.minStay > 1 ? <span className="text-[10px] font-semibold text-warn">Min {p.minStay}n</span> : null}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-xs text-ink-3">Prices are per night (breakfast included), before service charge and VAT. Staff-only rate plans (corporate, long stay) adjust these. Click a day to change it.</p>
      {cell && <DayEditor typeId={cell.typeId} date={cell.date} onClose={() => setCell(null)} />}
      {bulk && <BulkModal onClose={() => setBulk(false)} />}
    </Panel>
  )
}

function DayEditor({ typeId, date, onClose }: { typeId: string; date: string; onClose: () => void }) {
  const book = useRateBook()
  const run = useHotel((s) => s.run)
  const type = useSortedTypes().find((t) => t.id === typeId)!
  const p = priceFor(book, typeId, date)
  const [price, setPrice] = useState(String(p.price))
  const [minStay, setMinStay] = useState(String(p.minStay))
  const [stop, setStop] = useState(p.stopSell)
  const value = Number(price)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`${type.name} · ${fmtDate(date, 'EEEE d MMM')}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('rates.dayRules', { typeIds: [typeId], dates: [date], rule: { price: value && value !== p.derived ? value : null, stopSell: stop, minStay: Number(minStay) } })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Rate saved', `${type.name} · ${fmtDate(date, 'EEE d MMM')} · ${naira(value || p.derived)}${stop ? ' · closed' : ''}`)
              onClose()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="rounded-lg bg-sunken p-3 text-[13px]">
        <div className="flex justify-between">
          <span className="text-ink-2">Base rate</span>
          <span className="num">{naira(book.baseRates[typeId] ?? 0)}</span>
        </div>
        {p.weekend && (
          <div className="flex justify-between">
            <span className="text-ink-2">Weekend uplift +{Math.round(book.weekendUplift * 100)}%</span>
          </div>
        )}
        {p.season && (
          <div className="flex justify-between">
            <span className="text-ink-2">
              {p.season.name} {p.season.adjust >= 0 ? '+' : ''}
              {Math.round(p.season.adjust * 100)}%
            </span>
          </div>
        )}
        <div className="mt-1 flex justify-between border-t border-line pt-1 font-medium">
          <span>Standard price for this day</span>
          <span className="num">{naira(p.derived)}</span>
        </div>
      </div>
      <Field label="Price for this day (₦)" hint={value && value !== p.derived ? 'Special rate. It overrides the standard price.' : 'Matches the standard price.'} className="mt-4">
        <div className="flex gap-2">
          <Input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} />
          <Button onClick={() => setPrice(String(p.derived))}>Use standard</Button>
        </div>
      </Field>
      <Field label="Minimum stay for arrivals on this day" className="mt-3">
        <Select value={minStay} onChange={(e) => setMinStay(e.target.value)}>
          <option value="1">No minimum</option>
          {[2, 3, 4, 5, 7].map((n) => (
            <option key={n} value={n}>
              {n} nights
            </option>
          ))}
        </Select>
      </Field>
      <Checkbox className="mt-4" checked={stop} onChange={setStop} label="Close to new bookings (stop-sell)" sub="Hides the room type online for this night. Front desk can still book it." />
    </Modal>
  )
}

function BulkModal({ onClose }: { onClose: () => void }) {
  const today = useToday()
  const types = useSortedTypes()
  const run = useHotel((s) => s.run)
  const [sel, setSel] = useState<string[]>(types.map((t) => t.id))
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(shift(today, 6))
  const [dow, setDow] = useState([0, 1, 2, 3, 4, 5, 6])
  const [change, setChange] = useState<'pct' | 'price' | 'min' | 'close' | 'open' | 'reset'>('pct')
  const [value, setValue] = useState('10')
  const dates = useMemo(() => {
    const out: string[] = []
    for (let d = from; d <= to && out.length < 400; d = shift(d, 1)) if (dow.includes(weekday(d))) out.push(d)
    return out
  }, [from, to, dow])
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Bulk update"
      description="Change many days and room types at once, for example raising weekend prices for a conference."
      footer={
        <>
          <span className="mr-auto text-xs text-ink-3">{dates.length * sel.length} day-rates will change</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!dates.length || !sel.length}
            onClick={async () => {
              const rule = change === 'pct' ? { adjustPct: Number(value) } : change === 'price' ? { price: Number(value) } : change === 'min' ? { minStay: Number(value) } : change === 'close' ? { stopSell: true } : change === 'open' ? { stopSell: false } : { price: null, stopSell: false, minStay: 1 }
              const r = await run('rates.dayRules', { typeIds: sel, dates, rule })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Rates updated', `${dates.length} days × ${sel.length} room types`)
              onClose()
            }}
          >
            Apply
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1.5 text-xs font-medium text-ink-2">Room types</div>
          <div className="space-y-1.5">
            {types.map((t) => (
              <Checkbox key={t.id} checked={sel.includes(t.id)} onChange={(v) => setSel(v ? [...sel, t.id] : sel.filter((x) => x !== t.id))} label={t.name} />
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="From">
              <Input type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <Input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-1">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
              <button key={d} type="button" onClick={() => setDow(dow.includes(i) ? dow.filter((x) => x !== i) : [...dow, i])} className={cn('h-8 w-11 rounded-md text-xs font-medium', dow.includes(i) ? 'bg-ink text-canvas' : 'bg-sunken text-ink-3 ring-1 ring-line')}>
                {d}
              </button>
            ))}
          </div>
          <Field label="Change">
            <Select value={change} onChange={(e) => setChange(e.target.value as typeof change)}>
              <option value="pct">Adjust price by %</option>
              <option value="price">Set a fixed price</option>
              <option value="min">Set minimum stay</option>
              <option value="close">Close to new bookings</option>
              <option value="open">Reopen for sale</option>
              <option value="reset">Reset to standard</option>
            </Select>
          </Field>
          {(change === 'pct' || change === 'price' || change === 'min') && (
            <Field label={change === 'price' ? 'Price (₦)' : change === 'pct' ? 'Percent (use − to lower)' : 'Nights'}>
              <Input value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d-]/g, ''))} />
            </Field>
          )}
        </div>
      </div>
    </Modal>
  )
}

function Types() {
  const types = useSortedTypes()
  const rooms = useHotel((s) => s.rooms)
  const plans = useHotel((s) => s.settings?.ratePlans ?? [])
  const run = useHotel((s) => s.run)
  const [rates, setRates] = useState<Record<string, string>>({})
  const [edit, setEdit] = useState<RoomType | null>(null)
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      {types.map((t) => {
        const draft = rates[t.id] ?? String(t.rate)
        const tr = rooms.filter((r) => r.typeId === t.id)
        return (
          <Panel key={t.id} title={t.name} subtitle={`${t.bed} · ${t.size} m² · up to ${t.capacity} guests · ${t.view}`} actions={<Button size="sm" variant="ghost" onClick={() => setEdit(t)}>Edit details</Button>} bodyClassName="p-4">
            <Field label="Base rate per night (₦)">
              <div className="flex gap-2">
                <Input inputMode="numeric" value={draft} onChange={(e) => setRates({ ...rates, [t.id]: e.target.value.replace(/\D/g, '') })} />
                <Button
                  variant="primary"
                  disabled={Number(draft) === t.rate || !Number(draft)}
                  onClick={async () => {
                    const r = await run('rates.baseRate', { typeId: t.id, rate: Number(draft) })
                    if (!r.ok) return toast.error('Not saved', r.error)
                    toast.success(`${t.name} base rate updated`, `Now ${naira(Number(draft))}. Days with a special rate keep their price.`)
                  }}
                >
                  Save
                </Button>
              </div>
            </Field>
            <dl className="mt-3 space-y-1 text-[13px]">
              {plans.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <dt className="text-ink-2">{p.name}</dt>
                  <dd className="num">{naira(planPrice(plans, p.id, t.rate))}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 text-xs text-ink-3">{tr.length} rooms · {tr.filter((r) => r.hk === 'ooo').length} out of order</div>
          </Panel>
        )
      })}
      {edit && <TypeModal type={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function TypeModal({ type, onClose }: { type: RoomType; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ ...type, amenities: type.amenities.join('\n') })
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Edit ${type.name}`}
      description="Shown on the hotel website and booking engine."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('roomType.update', { id: type.id, name: f.name, capacity: Number(f.capacity), bed: f.bed, size: Number(f.size), view: f.view, description: f.description, amenities: f.amenities.split('\n').map((s) => s.trim()).filter(Boolean), image: f.image })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Room type saved')
              onClose()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Bed">
          <Input value={f.bed} onChange={(e) => setF({ ...f, bed: e.target.value })} />
        </Field>
        <Field label="Size (m²)">
          <Input inputMode="numeric" value={f.size} onChange={(e) => setF({ ...f, size: Number(e.target.value.replace(/\D/g, '')) })} />
        </Field>
        <Field label="Sleeps">
          <Input inputMode="numeric" value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value.replace(/\D/g, '')) })} />
        </Field>
        <Field label="View">
          <Input value={f.view} onChange={(e) => setF({ ...f, view: e.target.value })} />
        </Field>
        <Field label="Photo (path or URL)">
          <Input value={f.image} onChange={(e) => setF({ ...f, image: e.target.value })} />
        </Field>
      </div>
      <Field label="Description" className="mt-3">
        <Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </Field>
      <Field label="Amenities (one per line)" className="mt-3">
        <Textarea rows={5} value={f.amenities} onChange={(e) => setF({ ...f, amenities: e.target.value })} />
      </Field>
    </Modal>
  )
}

function Rooms() {
  const rooms = useHotel((s) => s.rooms)
  const types = useSortedTypes()
  const [edit, setEdit] = useState<Partial<Room> | null>(null)
  const [type, setType] = useState('all')
  const sorted = [...rooms].filter((r) => type === 'all' || r.typeId === type).sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
  const run = useHotel((s) => s.run)
  return (
    <Panel
      title={`${rooms.filter((r) => r.active !== false && r.hk !== 'ooo').length} of ${rooms.length} rooms in service`}
      actions={
        <>
          <Select value={type} onChange={(e) => setType(e.target.value)} className="w-48">
            <option value="all">All types</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="primary" onClick={() => setEdit({ typeId: types[0]?.id, floor: 1, active: true })}>
            <Plus className="size-3.5" /> Add room
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-6 lg:grid-cols-6">
        {sorted.map((r) => (
          <button key={r.id} type="button" onClick={() => setEdit(r)} className={cn('rounded-lg border px-2 py-2 text-left hover:bg-sunken', r.active === false ? 'border-dashed border-line-strong opacity-50' : 'border-line', r.hk === 'ooo' && 'border-danger/40')}>
            <div className="num text-[14px] font-semibold">{r.number}</div>
            <div className="text-xs text-ink-3">{types.find((t) => t.id === r.typeId)?.name ?? 'Assign category'}</div>
            <div className="text-xs">Floor {r.floor} / {r.active === false ? 'Inactive' : r.hk === 'ooo' ? 'Out of order' : 'In service'}</div>
          </button>
        ))}
      </div>
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          size="sm"
          title={edit.id ? `Room ${edit.number}` : 'Add a room'}
          footer={
            <>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!edit.number || !edit.typeId}
                onClick={async () => {
                  const r = await run('room.save', { id: edit.id, number: edit.number, typeId: edit.typeId, floor: Number(edit.floor), notes: edit.notes || undefined, active: edit.active !== false })
                  if (!r.ok) return toast.error('Not saved', r.error)
                  toast.success('Room saved')
                  setEdit(null)
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Room number">
                <Input value={edit.number ?? ''} onChange={(e) => setEdit({ ...edit, number: e.target.value })} />
              </Field>
              <Field label="Floor">
                <Input inputMode="numeric" value={edit.floor ?? ''} onChange={(e) => setEdit({ ...edit, floor: Number(e.target.value.replace(/\D/g, '')) })} />
              </Field>
            </div>
            <Field label="Room type">
              <Select value={edit.typeId} onChange={(e) => setEdit({ ...edit, typeId: e.target.value })}>
                <option value="" disabled>Choose a category</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Notes">
              <Input value={edit.notes ?? ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="e.g. Connecting with 212, accessible" />
            </Field>
            <Checkbox checked={edit.active !== false} onChange={(v) => setEdit({ ...edit, active: v })} label="In service (sellable)" />
          </div>
        </Modal>
      )}
    </Panel>
  )
}

function Seasons() {
  const today = useToday()
  const seasons = useHotel((s) => s.seasons)
  const uplift = useHotel((s) => s.settings?.weekendUplift ?? 0)
  const run = useHotel((s) => s.run)
  const [w, setW] = useState(String(Math.round(uplift * 100)))
  const [f, setF] = useState({ name: '', start: shift(today, 14), end: shift(today, 20), adjust: '20' })
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      <Panel icon={CalendarRangeIcon} title="Weekend pricing" subtitle="Added to every Friday and Saturday night, on top of the base rate." bodyClassName="p-4">
        <Field label="Uplift (%)">
          <div className="flex gap-2">
            <Input inputMode="numeric" value={w} onChange={(e) => setW(e.target.value.replace(/\D/g, ''))} />
            <Button
              variant="primary"
              onClick={async () => {
                const r = await run('rates.weekend', { value: Number(w) / 100 })
                if (!r.ok) return toast.error('Not saved', r.error)
                toast.success('Weekend pricing saved')
              }}
            >
              Save
            </Button>
          </div>
        </Field>
      </Panel>
      <Panel icon={CalendarRangeIcon} title="Seasons" subtitle="Date ranges that raise or lower every price, for festive periods, conferences or quiet months.">
        <Table minWidth={560}>
          <tbody>
            {[...seasons].sort((a, b) => a.start.localeCompare(b.start)).map((s) => (
              <tr key={s.id}>
                <Td>
                  <span className="font-medium">{s.name}</span> {s.end < today && <Badge>Ended</Badge>}
                </Td>
                <Td className="whitespace-nowrap">
                  {fmtDate(s.start, 'd MMM yyyy')} – {fmtDate(s.end, 'd MMM yyyy')}
                </Td>
                <Td align="right" className={s.adjust >= 0 ? 'text-ok' : 'text-danger'}>
                  {s.adjust >= 0 ? '+' : ''}
                  {Math.round(s.adjust * 100)}%
                </Td>
                <Td className="w-10">
                  <ActionButton
                    type="button"
                    aria-label={`Remove ${s.name}`}
                    onClick={async () => {
                      const r = await run('rates.seasonRemove', { id: s.id })
                      if (r.ok) toast.success(`${s.name} removed`)
                    }}
                    className="rounded p-1.5 text-ink-3 hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </ActionButton>
                </Td>
              </tr>
            ))}
            {!seasons.length && (
              <tr>
                <Td colSpan={4} className="py-6 text-center text-ink-3">
                  No seasons yet
                </Td>
              </tr>
            )}
          </tbody>
        </Table>
        <div className="grid-cols-1 grid gap-2 border-t border-line p-4 sm:grid-cols-[1fr_150px_150px_90px_auto] sm:items-end">
          <Field label="Name">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Christmas & New Year" />
          </Field>
          <Field label="Start">
            <Input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
          </Field>
          <Field label="End">
            <Input type="date" min={f.start} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
          </Field>
          <Field label="± %">
            <Input value={f.adjust} onChange={(e) => setF({ ...f, adjust: e.target.value.replace(/[^\d-]/g, '') })} />
          </Field>
          <Button
            variant="primary"
            disabled={f.name.length < 2}
            onClick={async () => {
              const r = await run('rates.seasonAdd', { name: f.name, start: f.start, end: f.end, adjust: Number(f.adjust) / 100 })
              if (!r.ok) return toast.error('Not added', r.error)
              toast.success(`${f.name} added`, 'Prices on the rate calendar and booking website updated.')
              setF({ ...f, name: '' })
            }}
          >
            Add
          </Button>
        </div>
      </Panel>
    </div>
  )
}

function Plans() {
  const plans = useHotel((s) => s.settings?.ratePlans ?? [])
  const run = useHotel((s) => s.run)
  const [list, setList] = useState<RatePlanDef[]>(plans)
  return (
    <Panel
      title="Rate plans"
      subtitle="What is included and how it changes the room rate. Online plans appear on the booking website."
      actions={
        <>
          <Button size="sm" onClick={() => setList([...list, { id: `P${list.length + 1}`, name: 'New plan', kind: 'percent', value: 0, description: '', online: false }])}>
            <Plus className="size-3.5" /> Add plan
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={async () => {
              const r = await run('rates.plans', { plans: list.map((p) => ({ ...p, value: Number(p.value), minNights: p.minNights ? Number(p.minNights) : undefined })) })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Rate plans saved')
            }}
          >
            Save plans
          </Button>
        </>
      }
    >
      <div className="divide-y divide-line">
        {list.map((p, i) => {
          const set = (patch: Partial<RatePlanDef>) => setList(list.map((x, j) => (j === i ? { ...x, ...patch } : x)))
          return (
            <div key={i} className="grid-cols-1 grid gap-3 p-4 sm:grid-cols-[90px_1fr_150px_110px_110px] sm:items-end">
              <Field label="Code">
                <Input value={p.id} onChange={(e) => set({ id: e.target.value.toUpperCase() })} disabled={['RO', 'BB', 'CORP'].includes(p.id)} />
              </Field>
              <Field label="Name">
                <Input value={p.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="Adjustment">
                <Select value={p.kind} onChange={(e) => set({ kind: e.target.value as RatePlanDef['kind'] })}>
                  <option value="fixed">₦ per night</option>
                  <option value="percent">% of rate</option>
                </Select>
              </Field>
              <Field label="Value">
                <Input value={p.value} onChange={(e) => set({ value: Number(e.target.value.replace(/[^\d-]/g, '')) })} />
              </Field>
              <Field label="Min nights">
                <Input value={p.minNights ?? ''} onChange={(e) => set({ minNights: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
              </Field>
              <Field label="Description" className="sm:col-span-4">
                <Input value={p.description} onChange={(e) => set({ description: e.target.value })} />
              </Field>
              <Checkbox checked={p.online} onChange={(v) => set({ online: v })} label="Sell online" />
            </div>
          )
        })}
      </div>
    </Panel>
  )
}

function Promos() {
  const today = useToday()
  const promos = useHotel((s) => s.promos)
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ code: '', percent: '10', validUntil: shift(today, 30), note: '' })
  const [error, setError] = useState<string>()
  return (
    <Panel icon={TicketPercentIcon} title="Promo codes" subtitle="Discounts guests enter on the booking website">
      <Table minWidth={760}>
        <thead>
          <tr>
            <Th>Code</Th>
            <Th>Discount</Th>
            <Th>Valid until</Th>
            <Th align="right">Times used</Th>
            <Th>Note</Th>
            <Th>Status</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {promos.map((p) => {
            const expired = p.validUntil < today
            return (
              <tr key={p.code}>
                <Td className="font-mono font-semibold">{p.code}</Td>
                <Td>{p.percent}% off room rate</Td>
                <Td>{fmtDate(p.validUntil, 'd MMM yyyy')}</Td>
                <Td align="right">{p.uses}</Td>
                <Td className="text-ink-2">{p.note}</Td>
                <Td>{expired ? <Badge>Expired</Badge> : p.active ? <Badge tone="ok" dot>Active</Badge> : <Badge tone="warn" dot>Paused</Badge>}</Td>
                <Td className="text-right">
                  {!expired && (
                    <Button size="sm" variant="ghost" onClick={() => run('rates.promoToggle', { code: p.code })}>
                      {p.active ? 'Pause' : 'Activate'}
                    </Button>
                  )}
                </Td>
              </tr>
            )
          })}
        </tbody>
      </Table>
      <div className="grid-cols-1 grid gap-2 border-t border-line p-4 sm:grid-cols-[170px_90px_160px_1fr_auto] sm:items-end">
        <Field label="New code" error={error}>
          <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="e.g. WEEKEND15" className="font-mono" />
        </Field>
        <Field label="% off">
          <Input inputMode="numeric" value={f.percent} onChange={(e) => setF({ ...f, percent: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Valid until">
          <Input type="date" min={today} value={f.validUntil} onChange={(e) => setF({ ...f, validUntil: e.target.value })} />
        </Field>
        <Field label="Note">
          <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Who it's for" />
        </Field>
        <Button
          variant="primary"
          disabled={!f.code || Number(f.percent) < 1 || Number(f.percent) > 50}
          onClick={async () => {
            const r = await run('rates.promoAdd', { code: f.code, percent: Number(f.percent), validUntil: f.validUntil, note: f.note || undefined })
            if (!r.ok) return setError(r.error)
            setError(undefined)
            toast.success(`${f.code.trim().toUpperCase()} created`, 'Guests can use it on the booking website now.')
            setF({ ...f, code: '', note: '' })
          }}
        >
          Create
        </Button>
      </div>
      <p className="flex items-center gap-1.5 border-t border-line px-4 py-3 text-xs text-ink-3">
        <Lock className="size-3.5" /> Discounts are capped at 50%. Larger discounts need a manual rate and manager approval.
      </p>
    </Panel>
  )
}

