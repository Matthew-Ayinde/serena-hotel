'use client'

import { BanIcon, CalendarClock, CalendarClockIcon, Plus, ReceiptTextIcon, SirenIcon, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Checkbox, Field, Input, Panel, PageHeader, Select, Stat, StatGrid, Tabs, Textarea } from '@/components/ui'
import { fmtDate, fmtDateTime, shift } from '@/lib/dates'
import type { MaintenanceTicket, PreventiveJob } from '@/lib/types'
import { useLookups, useQuery, useSortedRooms, useToday } from '@/lib/client/hooks'
import { canManageHousekeeping } from '@/lib/permissions'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

export default function Maintenance() {
  const tickets = useHotel((s) => s.maintenance)
  const staff = useHotel((s) => s.staff)
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const today = useToday()

  const [tab, setTab] = useState<'open' | 'resolved' | 'preventive'>('open')
  const [resolve, setResolve] = useState<MaintenanceTicket | null>(null)
  const [create, setCreate] = useState(false)
  const pm = useQuery<{ preventive: PreventiveJob[] }>({ type: 'misc' })
  const open = tickets.filter((t) => t.status !== 'resolved').sort((a, b) => (a.priority === 'urgent' ? -1 : 0) - (b.priority === 'urgent' ? -1 : 0) || b.createdAt.localeCompare(a.createdAt))
  const resolved = tickets.filter((t) => t.status === 'resolved')
  const techs = staff.filter((s) => s.active && canManageHousekeeping(s.role))
  const due = (pm.data?.preventive ?? []).filter((j) => shift(j.lastDone, j.everyDays) <= today)
  const update = async (t: MaintenanceTicket, patch: Partial<MaintenanceTicket>) => {
    const r = await run('maintenance.update', { id: t.id, ...patch })
    if (!r.ok) toast.error('Not saved', r.error)
  }
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Maintenance" description="Fault tickets from every department, rooms out of order, and the preventive schedule." actions={<Button variant="primary" onClick={() => setCreate(true)}><Plus className="size-4" />New ticket</Button>} />
      <StatGrid className="grid-cols-2 md:grid-cols-4">
        <Stat icon={ReceiptTextIcon} label="Open tickets" value={open.length} />
        <Stat icon={SirenIcon} label="Urgent" value={open.filter((t) => t.priority === 'urgent').length} tone={open.some((t) => t.priority === 'urgent') ? 'danger' : undefined} />
        <Stat icon={BanIcon} label="Rooms out of order" value={open.filter((t) => t.blocksRoom).length} />
        <Stat icon={CalendarClockIcon} label="Preventive jobs due" value={due.length} tone={due.length ? 'warn' : undefined} />
      </StatGrid>
      <Tabs className="mt-5" value={tab} onChange={setTab} items={[{ value: 'open', label: 'Open', count: open.length }, { value: 'resolved', label: 'Resolved' }, { value: 'preventive', label: 'Preventive schedule', count: due.length }]} />
      <div className="mt-4">
        {tab !== 'preventive' ? (
          <Panel>
            <ul className="divide-y divide-line">
              {(tab === 'open' ? open : resolved).map((t) => (
                <li key={t.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                  <Wrench className="mt-0.5 size-4 text-ink-3" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                      <span className="font-medium">{t.roomId ? `Room ${look.roomNo(t.roomId)}` : t.area}</span>
                      <span>· {t.issue}</span>
                      {t.priority === 'urgent' && <Badge tone="danger">Urgent</Badge>}
                      {t.blocksRoom && t.status !== 'resolved' && <Badge tone="warn">Room blocked</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-3">
                      Reported {fmtDateTime(t.createdAt)} by {look.actor(t.createdBy)}
                      {t.assignee ? ` · assigned to ${look.actor(t.assignee)}` : ''}
                      {t.resolution ? ` · ${t.resolution}` : ''}
                    </div>
                    {t.photos?.length ? (
                      <div className="mt-2 flex gap-2">
                        {t.photos.map((p) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={p} src={p} alt="" className="size-14 rounded-md object-cover" />
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {t.status !== 'resolved' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Select value={t.assignee ?? ''} onChange={(e) => update(t, { assignee: e.target.value, status: e.target.value ? 'in_progress' : 'open' })} className="w-40" aria-label="Assign">
                        <option value="">Unassigned</option>
                        {t.assignee && !techs.some(s => s.id === t.assignee) && <option disabled value={t.assignee}>{look.actor(t.assignee)} (unavailable)</option>}
                        {techs.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                      <Button size="sm" variant="primary" onClick={() => setResolve(t)}>
                        Resolve
                      </Button>
                    </div>
                  )}
                </li>
              ))}
              {!(tab === 'open' ? open : resolved).length && <li className="px-4 py-10 text-center text-[13px] text-ink-3">{tab === 'open' ? 'No open tickets. Everything is working.' : 'Nothing resolved recently.'}</li>}
            </ul>
          </Panel>
        ) : (
          <Panel icon={CalendarClockIcon} title="Preventive maintenance" subtitle="Recurring jobs that keep the building running">
            <ul className="divide-y divide-line">
              {(pm.data?.preventive ?? []).map((j) => {
                const next = shift(j.lastDone, j.everyDays)
                const overdue = next <= today
                return (
                  <li key={j.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <CalendarClock className="size-4 text-ink-3" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">{j.title}</div>
                      <div className="text-xs text-ink-3">
                        {j.area} · every {j.everyDays} days · last done {fmtDate(j.lastDone, 'd MMM yyyy')}
                        {j.assignee ? ` · ${look.actor(j.assignee)}` : ''}
                      </div>
                    </div>
                    <Badge tone={overdue ? 'warn' : 'ok'}>{overdue ? `Due ${fmtDate(next)}` : `Next ${fmtDate(next)}`}</Badge>
                    <Button
                      size="sm"
                      onClick={async () => {
                        const r = await run('preventive.done', { id: j.id })
                        if (!r.ok) return toast.error('Not saved', r.error)
                        toast.success(`${j.title} done`)
                        pm.reload()
                      }}
                    >
                      Mark done
                    </Button>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )}
      </div>
      {resolve && (
        <ResolveModal
          t={resolve}
          onClose={() => setResolve(null)}
          onSave={async (resolution) => {
            const r = await run('maintenance.update', { id: resolve.id, status: 'resolved', resolution })
            if (!r.ok) return toast.error('Not saved', r.error)
            toast.success('Ticket resolved', resolve.blocksRoom ? 'The room went to housekeeping for a full clean before sale.' : undefined)
            setResolve(null)
          }}
        />
      )}
      {create && <CreateTicket onClose={() => setCreate(false)} />}

    </div>
  )
}

function ResolveModal({ t, onClose, onSave }: { t: MaintenanceTicket; onClose: () => void; onSave: (r: string) => Promise<void> }) {
  const [text, setText] = useState('')
  return (
    <Modal open onClose={onClose} size="sm" title="Resolve ticket" description={t.issue} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={text.length < 3} onClick={() => onSave(text)}>Resolve</Button></>}>
      <Field label="What was done">
        <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Replaced AC capacitor, tested for 30 minutes" />
      </Field>
      {t.blocksRoom && <p className="mt-2 text-xs text-ink-3">The room goes back to housekeeping for a full clean, then on sale.</p>}
    </Modal>
  )
}

function CreateTicket({ onClose }: { onClose: () => void }) {
  const rooms = useSortedRooms()
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ roomId: '', area: '', issue: '', block: false, urgent: false })
  return (
    <Modal
      open
      onClose={onClose}
      title="New maintenance ticket"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={f.issue.length < 3 || (!f.roomId && !f.area)}
            onClick={async () => {
              const r = await run('maintenance.report', { roomId: f.roomId || undefined, area: f.roomId ? undefined : f.area, issue: f.issue, blocksRoom: !!f.roomId && f.block, priority: f.urgent ? 'urgent' : 'normal' })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Ticket created')
              onClose()
            }}
          >
            Create
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Room">
          <Select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
            <option value="">Public area</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.number}
              </option>
            ))}
          </Select>
        </Field>
        {!f.roomId && (
          <Field label="Area">
            <Input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="e.g. Lobby, pool deck, kitchen" />
          </Field>
        )}
      </div>
      <Field label="Issue" className="mt-3">
        <Textarea rows={2} value={f.issue} onChange={(e) => setF({ ...f, issue: e.target.value })} />
      </Field>
      <div className="mt-3 space-y-2">
        {f.roomId && <Checkbox checked={f.block} onChange={(v) => setF({ ...f, block: v })} label="Block room from sale (out of order)" />}
        <Checkbox checked={f.urgent} onChange={(v) => setF({ ...f, urgent: v })} label="Urgent" />
      </div>
    </Modal>
  )
}
