'use client'

import { BadgeCheckIcon, CalendarDaysIcon, LayersIcon, PartyPopperIcon, Plus, UsersIcon, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Field, Input, KeyValue, Panel, PageHeader, Select, Stat, StatGrid, Table, Td, Textarea, Th, cn, type Tone } from '@/components/ui'
import { dateRange, fmtDate, nightsBetween, shift } from '@/lib/dates'
import { naira, nairaCompact } from '@/lib/format'
import type { EventStatus, Hall, HotelEvent, PayMethod } from '@/lib/types'
import { useQuery, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

const STATUS_TONE: Record<EventStatus, Tone> = { Enquiry: 'neutral', 'Quote sent': 'info', Tentative: 'warn', 'Contract signed': 'gold', Confirmed: 'ok', Cancelled: 'danger' }
const STATUSES = Object.keys(STATUS_TONE) as EventStatus[]

export default function Events() {
  const { data, reload } = useQuery<{ halls: Hall[]; events: HotelEvent[] }>({ type: 'events' })
  const today = useToday()
  const run = useHotel((s) => s.run)
  const [sel, setSel] = useState<string | null>(null)
  const [edit, setEdit] = useState<Partial<HotelEvent> | null>(null)
  const [pay, setPay] = useState<HotelEvent | null>(null)
  const events = useMemo(() => (data?.events ?? []).filter((e) => e.status !== 'Cancelled'), [data])
  const upcoming = events.filter((e) => shift(e.start, e.days) > today)
  const selected = events.find((e) => e.id === (sel ?? upcoming[0]?.id))
  const days = dateRange(today, 14)
  const hallName = (id: string) => data?.halls.find((h) => h.id === id)?.name ?? id
  const firm = (s: EventStatus) => s === 'Confirmed' || s === 'Contract signed'

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Events & banquets"
        description="Hall bookings, quotes, banquet event orders and deposit schedules."
        actions={
          <Button variant="primary" onClick={() => setEdit({ status: 'Enquiry', hallId: data?.halls[0]?.id, start: shift(today, 14), days: 1, pax: 50, value: 0, paid: 0, times: '10:00 – 16:00', menu: '', setup: '', av: '' })}>
            <Plus className="size-4" /> New enquiry
          </Button>
        }
      />
      <StatGrid className="grid-cols-2 md:grid-cols-4">
        <Stat icon={CalendarDaysIcon} label="Upcoming events" value={upcoming.length} />
        <Stat icon={UsersIcon} label="Guests expected" value={upcoming.reduce((s, e) => s + e.pax, 0).toLocaleString('en-NG')} />
        <Stat icon={BadgeCheckIcon} label="Confirmed revenue" value={nairaCompact(upcoming.filter((e) => firm(e.status)).reduce((s, e) => s + e.value, 0))} />
        <Stat icon={LayersIcon} label="Pipeline incl. quotes" value={nairaCompact(upcoming.reduce((s, e) => s + e.value, 0))} />
      </StatGrid>

      <Panel icon={CalendarDaysIcon} className="mt-4" title="Hall calendar · next 14 days" subtitle="Solid = confirmed or contracted. Dashed = enquiry, quote or tentative hold.">
        <div className="scroll-thin overflow-x-auto">
          <div style={{ minWidth: 980 }}>
            <div className="grid border-b border-line" style={{ gridTemplateColumns: '160px repeat(14, 1fr)' }}>
              <div />
              {days.map((d) => (
                <div key={d} className={cn('border-l border-line py-2 text-center text-[11px]', d === today && 'bg-gold-soft')}>
                  <div className="font-semibold text-ink-3 uppercase">{fmtDate(d, 'EEE')}</div>
                  <div>{fmtDate(d, 'd')}</div>
                </div>
              ))}
            </div>
            {(data?.halls ?? []).map((h) => (
              <div key={h.id} className="grid border-b border-line" style={{ gridTemplateColumns: '160px 1fr' }}>
                <div className="px-3 py-3">
                  <div className="text-[13px] font-medium">{h.name}</div>
                  <div className="text-[11px] text-ink-3">{h.capacity}</div>
                </div>
                <div className="relative h-16">
                  {events
                    .filter((e) => e.hallId === h.id)
                    .map((e) => {
                      const s = nightsBetween(today, e.start)
                      if (s + e.days < 0 || s > 13) return null
                      const left = Math.max(0, s) / 14
                      const width = (Math.min(14, s + e.days) - Math.max(0, s)) / 14
                      return (
                        <button key={e.id} type="button" onClick={() => setSel(e.id)} style={{ left: `${left * 100}%`, width: `${width * 100}%` }} className={cn('absolute top-2 bottom-2 overflow-hidden rounded-md px-2 text-left text-xs', firm(e.status) ? 'bg-ink text-canvas' : 'border border-dashed border-gold bg-gold-soft text-gold-ink', selected?.id === e.id && 'ring-2 ring-gold')}>
                          <div className="truncate font-medium">{e.name}</div>
                          <div className="truncate opacity-70">{e.pax} guests</div>
                        </button>
                      )
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="grid-cols-1 mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel icon={PartyPopperIcon} title="Events">
          <Table minWidth={760}>
            <thead>
              <tr>
                <Th>Event</Th>
                <Th>Date</Th>
                <Th>Space</Th>
                <Th align="right">Guests</Th>
                <Th>Status</Th>
                <Th align="right">Value</Th>
                <Th align="right">Deposit</Th>
              </tr>
            </thead>
            <tbody>
              {[...events]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map((e) => {
                  const pct = e.value ? e.paid / e.value : 0
                  return (
                    <tr key={e.id} onClick={() => setSel(e.id)} className={cn('cursor-pointer hover:bg-sunken/60', selected?.id === e.id && 'bg-gold-soft/40')}>
                      <Td>
                        <div className="font-medium">{e.name}</div>
                        <div className="text-xs text-ink-3">{e.client}</div>
                      </Td>
                      <Td className="whitespace-nowrap">{fmtDate(e.start, 'EEE d MMM')}</Td>
                      <Td>{hallName(e.hallId)}</Td>
                      <Td align="right">{e.pax}</Td>
                      <Td>
                        <Badge tone={STATUS_TONE[e.status]}>{e.status}</Badge>
                      </Td>
                      <Td align="right">{nairaCompact(e.value)}</Td>
                      <Td align="right" className={e.status === 'Contract signed' && pct < 0.5 ? 'text-warn' : ''}>
                        {e.paid ? `${Math.round(pct * 100)}%` : '—'}
                      </Td>
                    </tr>
                  )
                })}
            </tbody>
          </Table>
        </Panel>
        {selected && (
          <Panel
            title="Banquet event order"
            subtitle={selected.name}
            actions={
              <>
                <Button size="sm" onClick={() => setPay(selected)}>
                  <Wallet className="size-3.5" /> Payment
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEdit(selected)}>
                  Edit
                </Button>
              </>
            }
            bodyClassName="px-4 py-2"
          >
            <dl className="divide-y divide-line">
              <KeyValue label="Client">{selected.client}</KeyValue>
              <KeyValue label="Date">
                {fmtDate(selected.start, 'EEE d MMM yyyy')}
                {selected.days > 1 ? ` + ${selected.days - 1} day` : ''}
              </KeyValue>
              <KeyValue label="Times">{selected.times}</KeyValue>
              <KeyValue label="Space">{hallName(selected.hallId)}</KeyValue>
              <KeyValue label="Guests">{selected.pax}</KeyValue>
              <KeyValue label="Menu">{selected.menu}</KeyValue>
              <KeyValue label="Set-up">{selected.setup}</KeyValue>
              <KeyValue label="AV">{selected.av}</KeyValue>
              <KeyValue label="Value">{naira(selected.value)}</KeyValue>
              <KeyValue label="Paid">{naira(selected.paid)}</KeyValue>
            </dl>
            <div className="mt-3 mb-2 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Deposit schedule</div>
            {[
              { label: 'On signing (50%)', due: shift(selected.start, -21), amount: selected.value / 2, paid: selected.paid >= selected.value / 2 },
              { label: 'Balance (50%)', due: shift(selected.start, -7), amount: selected.value / 2, paid: selected.paid >= selected.value },
            ].map((d) => (
              <div key={d.label} className="flex items-center justify-between py-1.5 text-[13px]">
                <span>
                  {d.label}
                  <span className="block text-xs text-ink-3">
                    {naira(d.amount)} · due {fmtDate(d.due)}
                  </span>
                </span>
                {d.paid ? <Badge tone="ok">Paid</Badge> : d.due < today ? <Badge tone="danger">Overdue</Badge> : <Badge>Due</Badge>}
              </div>
            ))}
          </Panel>
        )}
      </div>

      {edit && <EventModal edit={edit} setEdit={setEdit} halls={data?.halls ?? []} onSaved={reload} run={run} />}
      {pay && <EventPayment ev={pay} onClose={() => setPay(null)} onDone={reload} />}
    </div>
  )
}

function EventModal({ edit, setEdit, halls, onSaved, run }: { edit: Partial<HotelEvent>; setEdit: (e: Partial<HotelEvent> | null) => void; halls: Hall[]; onSaved: () => void; run: ReturnType<typeof useHotel.getState>['run'] }) {
  const num = (v: string) => Number(v.replace(/\D/g, ''))
  return (
    <Modal
      open
      onClose={() => setEdit(null)}
      size="lg"
      title={edit.id ? `Edit ${edit.name}` : 'New event enquiry'}
      footer={
        <>
          <Button onClick={() => setEdit(null)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!edit.name || !edit.client}
            onClick={async () => {
              const { id, createdAt, ...d } = edit as HotelEvent
              void createdAt
              const r = await run('entity.save', { entity: 'event', id, data: { ...d, days: Number(d.days), pax: Number(d.pax), value: Number(d.value), paid: Number(d.paid) } })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Event saved')
              setEdit(null)
              onSaved()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Event name">
          <Input value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
        </Field>
        <Field label="Client">
          <Input value={edit.client ?? ''} onChange={(e) => setEdit({ ...edit, client: e.target.value })} />
        </Field>
        <Field label="Email">
          <Input value={edit.email ?? ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
        </Field>
        <Field label="Phone">
          <Input value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
        </Field>
        <Field label="Hall">
          <Select value={edit.hallId} onChange={(e) => setEdit({ ...edit, hallId: e.target.value })}>
            {halls.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as EventStatus })}>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" value={edit.start} onChange={(e) => setEdit({ ...edit, start: e.target.value })} />
          </Field>
          <Field label="Days">
            <Input inputMode="numeric" value={edit.days ?? 1} onChange={(e) => setEdit({ ...edit, days: num(e.target.value) })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Guests">
            <Input inputMode="numeric" value={edit.pax ?? ''} onChange={(e) => setEdit({ ...edit, pax: num(e.target.value) })} />
          </Field>
          <Field label="Times">
            <Input value={edit.times ?? ''} onChange={(e) => setEdit({ ...edit, times: e.target.value })} />
          </Field>
        </div>
        <Field label="Quote value (₦)">
          <Input inputMode="numeric" value={edit.value ?? ''} onChange={(e) => setEdit({ ...edit, value: num(e.target.value) })} />
        </Field>
        <Field label="Menu">
          <Input value={edit.menu ?? ''} onChange={(e) => setEdit({ ...edit, menu: e.target.value })} />
        </Field>
        <Field label="Set-up">
          <Input value={edit.setup ?? ''} onChange={(e) => setEdit({ ...edit, setup: e.target.value })} />
        </Field>
        <Field label="AV">
          <Input value={edit.av ?? ''} onChange={(e) => setEdit({ ...edit, av: e.target.value })} />
        </Field>
      </div>
      <Field label="Notes" className="mt-3">
        <Textarea rows={2} value={edit.notes ?? ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
      </Field>
    </Modal>
  )
}

function EventPayment({ ev, onClose, onDone }: { ev: HotelEvent; onClose: () => void; onDone: () => void }) {
  const run = useHotel((s) => s.run)
  const [amount, setAmount] = useState(String(Math.max(0, ev.value - ev.paid)))
  const [method, setMethod] = useState<PayMethod>('Bank transfer')
  const [ref, setRef] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Payment · ${ev.name}`}
      description={`${naira(ev.paid)} of ${naira(ev.value)} paid`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!Number(amount)}
            onClick={async () => {
              const r = await run('event.payment', { id: ev.id, amount: Number(amount), method, ref: ref || undefined })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Payment recorded')
              onDone()
              onClose()
            }}
          >
            Record
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Amount (₦)">
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
            {['Bank transfer', 'Card', 'Cash', 'Paystack'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference">
          <Input value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
