'use client'

import { formatDistanceToNowStrict } from 'date-fns'
import { BedDoubleIcon, Camera, Check, CircleCheckIcon, Clock, GlassWater, PackagePlusIcon, PackageSearch, PackageSearchIcon, Play, Plus, Wrench } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Checkbox, EmptyState, Field, Input, Panel, PageHeader, Segmented, Select, Spinner, Textarea, cn, usePendingAction } from '@/components/ui'
import { fmtDateTime, fmtTime } from '@/lib/dates'
import { INSPECTION_CHECKLIST } from '@/lib/defaults'
import { naira } from '@/lib/format'
import { occupants, roomState } from '@/lib/rooms'
import { canManageHousekeeping, SUPERVISOR_TEAMS } from '@/lib/permissions'
import type { LostItem, Role, Task } from '@/lib/types'
import { useLookups, useNow, useQuery, useSortedRooms, useToday, useUser } from '@/lib/client/hooks'
import { compressImage, useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { Requests } from './front-desk'
import { RoomStateBadge } from '../status'

type View = 'requests' | 'all' | 'rooms' | 'lost'

export default function Housekeeping() {
  const user = useUser()!
  const params = useSearchParams()
  const tasks = useHotel((s) => s.tasks)
  const reservations = useHotel((s) => s.reservations)
  const staff = useHotel((s) => s.staff)
  const today = useToday()
  const look = useLookups()
  const rooms = useSortedRooms()
  useNow(30_000)
  const initial = params.get('view')
  const [view, setView] = useState<View>(initial === 'rooms' || initial === 'lost' || initial === 'requests' ? initial : 'all')
  const pending = useHotel(s => s.requests.filter(q => (SUPERVISOR_TEAMS.some(team => team === q.dept)) && q.status !== 'resolved').length)
  const [fault, setFault] = useState<string | null>(null)
  const [inspect, setInspect] = useState<Task | null>(null)
  const [assign, setAssign] = useState(false)
  const [minibar, setMinibar] = useState<string | null>(null)
  const run = useHotel((s) => s.run)

  const occ = useMemo(() => occupants(reservations), [reservations])
  const arrivals = useMemo(() => new Map(reservations.filter((r) => r.status === 'confirmed' && r.checkIn === today && r.roomId).map((r) => [r.roomId!, r])), [reservations, today])
  const open = tasks.filter((t) => t.status !== 'done').sort((a, b) => (a.status === 'in_progress' ? -1 : 0) - (b.status === 'in_progress' ? -1 : 0) || (arrivals.has(b.roomId) ? 1 : 0) - (arrivals.has(a.roomId) ? 1 : 0) || look.roomNo(a.roomId).localeCompare(look.roomNo(b.roomId), undefined, { numeric: true }))
  const done = tasks.filter((t) => t.status === 'done' && (t.doneAt ?? '') >= today).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
  const total = open.length + done.length
  const team = staff.filter((s) => (s.role === 'housekeeping' || canManageHousekeeping(s.role)) && s.active)

  const start = async (t: Task) => {
    const r = await run('task.start', { id: t.id })
    if (!r.ok) return toast.error('Not started', r.error)
    toast.info(`Room ${look.roomNo(t.roomId)} · cleaning started`, r.queued ? 'Saved offline — it will sync when you are back online.' : undefined)
  }
  const complete = async (t: Task) => {
    if (t.type === 'Inspection') return setInspect(t)
    const r = await run('task.complete', { id: t.id })
    if (!r.ok) return toast.error('Not saved', r.error)
    const arrival = arrivals.get(t.roomId)
    toast.success(`Room ${look.roomNo(t.roomId)} is clean`, r.queued ? 'Saved offline — it will sync when you are back online.' : arrival ? `Front desk can now check in ${look.guestName(arrival.guestId)}.` : 'Front desk and calendar updated.')
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Housekeeping"
        description="Work directly from the queue or assign rooms to your team."
        actions={
          <>
            <Segmented value={view} onChange={setView} items={[{ value: 'all', label: 'All tasks' }, { value: 'requests', label: `Requests (${pending})` }, { value: 'rooms', label: 'Rooms' }, { value: 'lost', label: 'Lost & found' }]} />
            {canManageHousekeeping(user.role) && (
              <Button onClick={() => setAssign(true)}>
                <Plus className="size-4" /> Assign task
              </Button>
            )}
          </>
        }
      />

      {view === 'requests' && <Requests housekeeping />}
      {view === 'all' && (
        <>
          <div className="rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[15px] font-semibold">
                {done.length} of {total} tasks done
              </span>
              <span className="text-xs text-ink-3">{open.filter((t) => arrivals.has(t.roomId)).length} with guests arriving today</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${total ? (done.length / total) * 100 : 0}%` }} />
            </div>
          </div>

          {open.length ? (
            <div className="grid-cols-1 mt-4 grid gap-3 md:grid-cols-2">
              {open.map((t) => {
                const room = look.room(t.roomId)
                const occupant = occ.get(t.roomId)
                const arrival = arrivals.get(t.roomId)
                const vip = (occupant && look.guest(occupant.guestId)?.vip) || (arrival && look.guest(arrival.guestId)?.vip)
                const active = t.status === 'in_progress'
                return (
                  <article key={t.id} className={cn('rounded-card border bg-surface p-4', active ? 'border-gold ring-2 ring-gold/20' : 'border-line')}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="num text-[28px] leading-none font-semibold">{room?.number}</div>
                        <div className="mt-1 text-xs text-ink-3">
                          {look.typeName(room?.typeId ?? '')} · Floor {room?.floor}
                        </div>
                      </div>
                      <Select aria-label={`Assign room ${room?.number}`} className="max-w-44" value={t.assignee}
                        onChange={async e => {
                          const result = await run('task.assign', { id: t.id, assignee: e.target.value })
                          if (!result.ok) toast.error('Not assigned', result.error)
                        }}>
                        <option value="">Unassigned</option>
                        {t.assignee && !team.some(a => a.id === t.assignee) && <option disabled value={t.assignee}>{look.actor(t.assignee)} (unavailable)</option>}
                        {team.filter(a => t.type !== 'Inspection' || canManageHousekeeping(a.role)).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </Select>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge tone={t.type === 'Inspection' ? 'gold' : t.type === 'Stay-over' ? 'info' : 'neutral'}>{t.type}</Badge>
                      {arrival && <Badge tone="warn">Arrival {arrival.eta ?? 'today'}</Badge>}
                      {vip && <Badge tone="gold">VIP in room</Badge>}
                      <Badge>{occupant ? `Occupied · ${look.guest(occupant.guestId)?.lastName}` : 'Vacant'}</Badge>
                    </div>
                    {t.note && <p className="mt-3 rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-2">{t.note}</p>}
                    {active && t.startedAt && (
                      <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-gold-ink">
                        <Clock className="size-3.5" /> Started {formatDistanceToNowStrict(new Date(t.startedAt))} ago
                      </p>
                    )}
                    <div className="mt-4 flex gap-2">
                      {t.status === 'todo' && t.type !== 'Inspection' ? (
                        <Button size="lg" className="flex-1" onClick={() => start(t)}>
                          <Play className="size-4" /> Start cleaning
                        </Button>
                      ) : (
                        <Button size="lg" variant="primary" className="flex-1" onClick={() => complete(t)}>
                          <Check className="size-4" /> {t.type === 'Inspection' ? 'Inspect room' : 'Mark clean'}
                        </Button>
                      )}
                      {occupant && (
                        <Button size="lg" variant="ghost" title="Post minibar" aria-label="Post minibar" onClick={() => setMinibar(t.roomId)}>
                          <GlassWater className="size-4" />
                        </Button>
                      )}
                      <Button size="lg" variant="ghost" title="Report a fault" aria-label="Report a fault" onClick={() => setFault(t.roomId)}>
                        <Wrench className="size-4" />
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <Panel className="mt-4">
              <EmptyState title="All tasks done" body="New tasks appear here automatically when guests check out and after the night audit." />
            </Panel>
          )}

          {done.length > 0 && (
            <Panel icon={CircleCheckIcon} className="mt-4" title="Completed today">
              <ul className="divide-y divide-line">
                {done.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <Check className="size-4 text-ok" />
                    <span className="num font-medium">{look.roomNo(t.roomId)}</span>
                    <span className="text-ink-2">{t.type}</span>
                    {t.photos?.length ? <Camera className="size-3.5 text-ink-3" /> : null}
                    <span className="ml-auto text-xs text-ink-3">
                      {look.actor(t.assignee)} · {t.doneAt ? fmtTime(t.doneAt) : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}

      {view === 'rooms' && <RoomsView onFault={setFault} onMinibar={setMinibar} />}
      {view === 'lost' && <LostFound />}

      {fault && <FaultModal roomId={fault} onClose={() => setFault(null)} />}
      {inspect && <InspectModal task={inspect} onClose={() => setInspect(null)} />}
      {minibar && <MinibarModal roomId={minibar} onClose={() => setMinibar(null)} />}
      {assign && <AssignModal team={team} rooms={rooms} onClose={() => setAssign(false)} />}
    </div>
  )
}

function RoomsView({ onFault, onMinibar }: { onFault: (id: string) => void; onMinibar: (id: string) => void }) {
  const rooms = useSortedRooms()
  const reservations = useHotel((s) => s.reservations)
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const occ = useMemo(() => occupants(reservations), [reservations])
  const [floor, setFloor] = useState('all')
  const floors = [...new Set(rooms.map((r) => r.floor))]
  const shown = rooms.filter((r) => floor === 'all' || String(r.floor) === floor)
  return (
    <Panel icon={BedDoubleIcon} title="All rooms" actions={<Select value={floor} onChange={(e) => setFloor(e.target.value)} className="w-36"><option value="all">All floors</option>{floors.map((f) => <option key={f} value={f}>Floor {f}</option>)}</Select>}>
      <ul className="divide-y divide-line">
        {shown.map((r) => {
          const state = roomState(r, occ.get(r.id))
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <span className="num w-12 text-[15px] font-semibold">{r.number}</span>
              <span className="hidden w-36 truncate text-xs text-ink-3 sm:block">{look.typeName(r.typeId)}</span>
              <RoomStateBadge state={state} />
              {r.oooReason && <span className="truncate text-xs text-ink-3">{r.oooReason}</span>}
              <span className="ml-auto flex flex-wrap gap-1.5">
                {r.hk === 'ooo' ? (
                  <Badge>Awaiting maintenance</Badge>
                ) : (
                  <>
                    {occ.has(r.id) && (
                      <Button size="sm" variant="ghost" onClick={() => onMinibar(r.id)}>Post minibar</Button>
                    )}
                    {r.hk !== 'dirty' && (
                      <Button size="sm" variant="ghost" onClick={async () => { const x = await run('room.setHk', { roomId: r.id, hk: 'dirty' }); if (!x.ok) toast.error('Not changed', x.error) }}>
                        Mark dirty
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => onFault(r.id)}>
                      Report fault
                    </Button>
                  </>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

const ISSUES = ['AC not cooling', 'Leaking tap or shower', 'TV not working', 'Light bulb out', 'Door lock fault', 'Blocked drain', 'Other']

function usePhotoPreparation(attach: (image: string) => void) {
  return usePendingAction(async (file: File) => {
    try {
      attach(await compressImage(file, 1200, 0.75))
    } catch {
      toast.error('Photo not attached', 'Try another image.')
    }
  })
}

export function FaultModal({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const no = look.roomNo(roomId)
  const [issue, setIssue] = useState(ISSUES[0]!)
  const [other, setOther] = useState('')
  const [block, setBlock] = useState(false)
  const [urgent, setUrgent] = useState(false)
  const [photo, setPhoto] = useState<string>()
  const { pending: processing, invoke: prepare } = usePhotoPreparation(setPhoto)
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Report a fault · Room ${no}`}
      description="Creates a maintenance ticket. Blocking the room takes it off sale until it's fixed."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={processing || (issue === 'Other' && other.trim().length < 3)}
            onClick={async () => {
              setBusy(true)
              const r = await run('maintenance.report', { roomId, issue: issue === 'Other' ? other.trim() : issue, blocksRoom: block, priority: urgent || block ? 'urgent' : 'normal', photo })
              setBusy(false)
              if (!r.ok) return toast.error('Not reported', r.error)
              toast.success('Fault reported', block ? `Room ${no} is out of order and blocked on the calendar.` : `Maintenance notified about Room ${no}.`)
              onClose()
            }}
          >
            Send to maintenance
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Issue">
          <Select value={issue} onChange={(e) => setIssue(e.target.value)}>
            {ISSUES.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </Select>
        </Field>
        {issue === 'Other' && (
          <Field label="Describe the fault">
            <Input value={other} onChange={(e) => setOther(e.target.value)} autoFocus />
          </Field>
        )}
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
          {processing ? <Spinner /> : <Camera className="size-4" />} {photo ? 'Photo attached' : 'Add a photo (optional)'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={processing || busy} onChange={e => e.target.files?.[0] && prepare(e.target.files[0])} />
        </label>
        <Checkbox checked={block} onChange={setBlock} label="Block room from sale (out of order)" />
        <Checkbox checked={urgent} onChange={setUrgent} label="Urgent" />
        <p className="text-xs text-ink-3">The maintenance team is alerted by email; WhatsApp alerts are simulated for now.</p>
      </div>
    </Modal>
  )
}

function InspectModal({ task, onClose }: { task: Task; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [list, setList] = useState(task.checklist ?? INSPECTION_CHECKLIST.map((item) => ({ item, done: false })))
  const [photos, setPhotos] = useState<string[]>([])
  const { pending: processing, invoke: prepare } = usePhotoPreparation(image => setPhotos(current => [...current, image]))
  const [busy, setBusy] = useState(false)
  const all = list.every((c) => c.done)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Inspect Room ${look.roomNo(task.roomId)}`}
      description="Tick every item. Add photos of anything the next attendant should see."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={processing || !all}
            onClick={async () => {
              setBusy(true)
              const r = await run('task.complete', { id: task.id, checklist: list, photos })
              setBusy(false)
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success(`Room ${look.roomNo(task.roomId)} inspected`, r.queued ? 'Saved offline. Front desk will update after sync.' : 'Ready to sell. Front desk and calendar updated.')
              onClose()
            }}
          >
            Pass inspection
          </Button>
        </>
      }
    >
      <ul className="space-y-2.5">
        {list.map((c, i) => (
          <li key={c.item}>
            <Checkbox checked={c.done} onChange={(v) => setList(list.map((x, j) => (j === i ? { ...x, done: v } : x)))} label={c.item} />
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {photos.map((p, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={p} alt="" className="size-14 rounded-md object-cover" />
        ))}
        {photos.length < 4 && (
          <label className="flex size-14 cursor-pointer items-center justify-center rounded-md border border-dashed border-line-strong text-ink-3 hover:bg-sunken">
            {processing ? <Spinner /> : <Camera className="size-4" />}
            <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={processing || busy} onChange={e => e.target.files?.[0] && prepare(e.target.files[0])} />
          </label>
        )}
      </div>
    </Modal>
  )
}

function MinibarModal({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [items, setItems] = useState('1')
  const [amount, setAmount] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Minibar · Room ${look.roomNo(roomId)}`}
      description="Posted to the guest's folio straight away."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!Number(amount)}
            onClick={async () => {
              const r = await run('minibar.post', { roomId, items: Number(items) || 1, amount: Number(amount) })
              if (!r.ok) return toast.error('Not posted', r.error)
              toast.success('Minibar posted', naira(Number(amount)))
              onClose()
            }}
          >
            Post to room
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Items used">
          <Input inputMode="numeric" value={items} onChange={(e) => setItems(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Amount (₦)">
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} autoFocus />
        </Field>
      </div>
    </Modal>
  )
}

function AssignModal({ team, rooms, onClose }: { team: { id: string; name: string; role: Role }[]; rooms: { id: string; number: string }[]; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ roomId: rooms[0]?.id ?? '', type: 'Departure clean', assignee: '', note: '' })
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Assign a task"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('task.create', { ...f, note: f.note || undefined })
              if (!r.ok) return toast.error('Not assigned', r.error)
              toast.success('Task assigned')
              onClose()
            }}
          >
            Assign
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Room">
          <Select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.number}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Task">
          <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, assignee: '' })}>
            {['Departure clean', 'Stay-over', 'Inspection', 'Deep clean'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Assigned to" hint="Optional. Unassigned work is credited to whoever completes it.">
          <Select value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}>
            <option value="">Unassigned</option>
            {team.filter(a => f.type !== 'Inspection' || canManageHousekeeping(a.role)).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note">
          <Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}

function LostFound() {
  const { data, reload } = useQuery<{ lostFound: LostItem[] }>({ type: 'misc' })
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [f, setF] = useState({ item: '', location: '' })
  const save = async (id: string | undefined, d: Partial<LostItem>) => {
    const r = await run('entity.save', { entity: 'lostFound', id, data: d })
    if (!r.ok) return toast.error('Not saved', r.error)
    reload()
    return true
  }
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Panel icon={PackageSearchIcon} title="Lost & found" subtitle="Items are held for 90 days">
        <ul className="divide-y divide-line">
          {(data?.lostFound ?? []).map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <PackageSearch className="size-4 text-ink-3" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium">{l.item}</div>
                <div className="text-xs text-ink-3">
                  {l.location} · found {fmtDateTime(l.foundAt)} by {look.actor(l.foundBy)}
                  {l.guestName ? ` · returned to ${l.guestName}` : ''}
                </div>
              </div>
              {l.status === 'held' ? (
                <Button size="sm" onClick={() => { const name = prompt('Returned to (guest name)'); if (name) return save(l.id, { item: l.item, location: l.location, status: 'returned', guestName: name }) }}>
                  Mark returned
                </Button>
              ) : (
                <Badge tone={l.status === 'returned' ? 'ok' : 'neutral'}>{l.status}</Badge>
              )}
            </li>
          ))}
          {!data?.lostFound.length && <li className="px-4 py-8 text-center text-[13px] text-ink-3">Nothing logged.</li>}
        </ul>
      </Panel>
      <Panel icon={PackagePlusIcon} title="Log an item" bodyClassName="p-4 space-y-3">
        <Field label="Item">
          <Input value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} placeholder="e.g. Black leather wallet" />
        </Field>
        <Field label="Where">
          <Input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="e.g. Room 312, pool deck" />
        </Field>
        <Button variant="primary" className="w-full" disabled={f.item.length < 2} onClick={async () => { if (await save(undefined, { ...f, status: 'held' })) { toast.success('Item logged'); setF({ item: '', location: '' }) } }}>
          Log item
        </Button>
      </Panel>
    </div>
  )
}
