'use client'

import { CalendarDaysIcon, CalendarPlusIcon, Car, Dumbbell, Flower2, MapPin, Plus, Shirt, Sparkles, SparklesIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Checkbox, EmptyState, Field, Input, Panel, PageHeader, Select, Table, Tabs, Td, Textarea, Th } from '@/components/ui'
import { fmtDate } from '@/lib/dates'
import { naira } from '@/lib/format'
import type { ServiceBooking, ServiceItem } from '@/lib/types'
import { useLookups, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

const ICON = { Spa: Flower2, Gym: Dumbbell, Tour: MapPin, Transport: Car, Laundry: Shirt, Other: Sparkles }

export default function Services() {
  const services = useHotel((s) => s.services)
  const bookings = useHotel((s) => s.serviceBookings)
  const run = useHotel((s) => s.run)
  const today = useToday()
  const user = useUser()!
  const [tab, setTab] = useState<'bookings' | 'catalogue'>('bookings')
  const [book, setBook] = useState<ServiceItem | null>(null)
  const [edit, setEdit] = useState<Partial<ServiceItem> | null>(null)
  const upcoming = bookings.filter((b) => b.status === 'booked').sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
  const past = bookings.filter((b) => b.status !== 'booked')
  const close = async (b: ServiceBooking, status: 'done' | 'cancelled', postToRoom = false) => {
    const r = await run('service.complete', { id: b.id, status, postToRoom })
    if (!r.ok) return toast.error('Not saved', r.error)
    toast.success(status === 'done' ? (postToRoom ? `${naira(b.price)} posted to the room` : 'Service completed') : 'Booking cancelled')
  }
  return (
    <div className="mx-auto max-w-[1300px]">
      <PageHeader title="Spa & services" description="Spa treatments, gym sessions, tours, transport and laundry, booked for guests and charged to their room." />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'bookings', label: 'Bookings', count: upcoming.length }, { value: 'catalogue', label: 'Services & prices' }]} />
      <div className="mt-5">
        {tab === 'bookings' ? (
          <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Panel icon={CalendarDaysIcon} title="Upcoming">
              {upcoming.length ? (
                <Table minWidth={640}>
                  <thead>
                    <tr>
                      <Th>When</Th>
                      <Th>Service</Th>
                      <Th>Guest</Th>
                      <Th align="right">Price</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {upcoming.map((b) => (
                      <tr key={b.id}>
                        <Td className="whitespace-nowrap">
                          {b.date === today ? 'Today' : fmtDate(b.date, 'EEE d MMM')} · {b.time}
                        </Td>
                        <Td>{b.name}</Td>
                        <Td>
                          {b.guestName}
                          {b.resId && <div className="text-xs text-ink-3">In house</div>}
                        </Td>
                        <Td align="right">{naira(b.price)}</Td>
                        <Td className="text-right whitespace-nowrap">
                          {b.resId ? (
                            <Button size="sm" variant="primary" onClick={() => close(b, 'done', true)}>
                              Done · post to room
                            </Button>
                          ) : (
                            <Button size="sm" variant="primary" onClick={() => close(b, 'done')}>
                              Done
                            </Button>
                          )}{' '}
                          <Button size="sm" variant="ghost" onClick={() => close(b, 'cancelled')}>
                            Cancel
                          </Button>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <EmptyState title="Nothing booked" body="Choose a service on the right to book it for a guest." />
              )}
              {past.length > 0 && (
                <div className="border-t border-line px-4 py-3 text-xs text-ink-3">
                  {past.length} completed or cancelled today and yesterday · {naira(past.filter((b) => b.status === 'done').reduce((s, b) => s + b.price, 0))} delivered
                </div>
              )}
            </Panel>
            <Panel icon={CalendarPlusIcon} title="Book a service">
              {!services.some((s) => s.active) && <div className="space-y-2 p-4 text-sm">
                <p>No services are on sale. A manager can publish a service with its price and duration.</p>
                {user.role === 'manager' && <Button onClick={() => setTab('catalogue')}>Set up services</Button>}
              </div>}
              <ul className="divide-y divide-line">
                {services
                  .filter((s) => s.active)
                  .map((s) => {
                    const Icon = ICON[s.category]
                    return (
                      <li key={s.id}>
                        <button type="button" onClick={() => setBook(s)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-sunken">
                          <Icon className="size-4 text-gold-ink" />
                          <span className="min-w-0 flex-1 truncate text-[13px]">{s.name}</span>
                          <span className="num text-xs text-ink-2">{naira(s.price)}</span>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            </Panel>
          </div>
        ) : (
          <Panel icon={SparklesIcon} title="Services & prices" actions={user.role === 'manager' && <Button size="sm" variant="primary" onClick={() => setEdit({ category: 'Spa', active: true, price: 0 })}><Plus className="size-3.5" />Add service</Button>}>
            <Table minWidth={640}>
              <thead>
                <tr>
                  <Th>Service</Th>
                  <Th>Category</Th>
                  <Th align="right">Duration</Th>
                  <Th align="right">Price</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.id}>
                    <Td>
                      <div className="font-medium">{s.name}</div>
                      {s.description && <div className="text-xs text-ink-3">{s.description}</div>}
                    </Td>
                    <Td>{s.category}</Td>
                    <Td align="right">{s.duration ? `${s.duration} min` : '—'}</Td>
                    <Td align="right">{naira(s.price)}</Td>
                    <Td>{s.active ? <Badge tone="ok">On sale</Badge> : <Badge>Hidden</Badge>}</Td>
                    <Td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setEdit(s)}>
                        Edit
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}
      </div>
      {book && <BookModal service={book} onClose={() => setBook(null)} />}
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit.id ? 'Edit service' : 'Add service'}
          footer={
            <>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!edit.name}
                onClick={async () => {
                  const { id, ...d } = edit
                  const r = await run('entity.save', { entity: 'service', id, data: { name: d.name, category: d.category, price: Number(d.price) || 0, duration: d.duration ? Number(d.duration) : undefined, description: d.description || undefined, active: d.active !== false } })
                  if (!r.ok) return toast.error('Not saved', r.error)
                  toast.success('Service saved')
                  setEdit(null)
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="Category">
              <Select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as ServiceItem['category'] })}>
                {Object.keys(ICON).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Price (₦, net)">
              <Input inputMode="numeric" value={edit.price ?? ''} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value.replace(/\D/g, '')) })} />
            </Field>
            <Field label="Duration (minutes)">
              <Input inputMode="numeric" value={edit.duration ?? ''} onChange={(e) => setEdit({ ...edit, duration: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
            </Field>
          </div>
          <Field label="Description" className="mt-3">
            <Textarea rows={2} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          </Field>
          <Checkbox className="mt-3" checked={edit.active !== false} onChange={(v) => setEdit({ ...edit, active: v })} label="On sale" />
        </Modal>
      )}
    </div>
  )
}

function BookModal({ service, onClose }: { service: ServiceItem; onClose: () => void }) {
  const reservations = useHotel((s) => s.reservations)
  const inHouse = useMemo(() => reservations.filter((r) => r.status === 'checked_in'), [reservations])
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const today = useToday()
  const [resId, setResId] = useState('')
  const [name, setName] = useState('')
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('16:00')
  // The stay can disappear while this is open (checked out on another device), so never assume it is still here.
  const stay = resId ? inHouse.find((r) => r.id === resId) : undefined
  const guestName = stay ? look.guestName(stay.guestId) : name
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Book ${service.name}`}
      description={naira(service.price)}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={guestName.trim().length < 2}
            onClick={async () => {
              const r = await run('service.book', { serviceId: service.id, resId: stay?.id, guestName, date, time })
              if (!r.ok) return toast.error('Not booked', r.error)
              toast.success(`${service.name} booked`, `${guestName} · ${fmtDate(date)} ${time}`)
              onClose()
            }}
          >
            Book
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="In-house guest">
          <Select value={stay ? resId : ''} onChange={(e) => setResId(e.target.value)}>
            <option value="">Not staying with us</option>
            {[...inHouse]
              .sort((a, b) => look.roomNo(a.roomId).localeCompare(look.roomNo(b.roomId), undefined, { numeric: true }))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  Room {look.roomNo(r.roomId)} · {look.guestName(r.guestId)}
                </option>
              ))}
          </Select>
        </Field>
        {!stay && (
          <Field label="Guest name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Time">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  )
}
