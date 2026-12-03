'use client'

import { BanknoteIcon, Check, NotebookPenIcon, PlaneIcon, Plus, PlusIcon, Printer, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Avatar, Badge, Button, Field, Input, Panel, PageHeader, Select, Table, Tabs, Td, Textarea, Th, cn } from '@/components/ui'
import { dateRange, fmtDate, shift } from '@/lib/dates'
import { naira } from '@/lib/format'
import { ROLE_LABEL } from '@/lib/permissions'
import type { Incident, LeaveRequest, PayrollRun, RosterShift, StaffUser } from '@/lib/types'
import { useHotelProfile, useLookups, useQuery, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { StaffModal } from '@/components/staff/staff-modal'

type Data = { staff: StaffUser[]; roster: RosterShift[]; leave: LeaveRequest[]; incidents: Incident[]; payroll: PayrollRun[] }
const SHIFTS: RosterShift['shift'][] = ['Morning', 'Afternoon', 'Night', 'Off']
const SHIFT_STYLE: Record<RosterShift['shift'], string> = { Morning: 'bg-gold-soft text-gold-ink', Afternoon: 'bg-info-soft text-info', Night: 'bg-ink text-canvas', Off: 'bg-sunken text-ink-3' }

export default function Hr() {
  const today = useToday()
  const [from, setFrom] = useState(today)
  const { data, reload } = useQuery<Data>({ type: 'hr', from })
  const [tab, setTab] = useState<'people' | 'roster' | 'leave' | 'payroll' | 'log'>('people')
  const [edit, setEdit] = useState<Partial<StaffUser> | null>(null)
  const staff = (data?.staff ?? []).filter((s) => s.active !== false)
  const pending = (data?.leave ?? []).filter((l) => l.status === 'pending')

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader title="Staff & HR" description="Staff records, duty rosters, leave, payroll preparation and the staff log." actions={<Button variant="primary" onClick={() => setEdit({ role: 'frontdesk', active: true })}><Plus className="size-4" />Add staff</Button>} />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'people', label: 'People', count: staff.length }, { value: 'roster', label: 'Roster' }, { value: 'leave', label: 'Leave', count: pending.length }, { value: 'payroll', label: 'Payroll' }, { value: 'log', label: 'Staff log' }]} />
      <div className="mt-5">
        {tab === 'people' && (
          <Panel>
            <Table minWidth={860}>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Department</Th>
                  <Th>Role</Th>
                  <Th>Phone</Th>
                  <Th>Started</Th>
                  <Th align="right">Monthly salary</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {(data?.staff ?? []).map((s) => (
                  <tr key={s.id} className={cn(s.active === false && 'opacity-50')}>
                    <Td>
                      <span className="flex items-center gap-2.5">
                        <Avatar initials={s.initials} size="sm" />
                        <span>
                          <span className="block font-medium">{s.name}</span>
                          <span className="block text-xs text-ink-3">{s.title}</span>
                        </span>
                      </span>
                    </Td>
                    <Td>{s.department ?? '—'}</Td>
                    <Td>{ROLE_LABEL[s.role]}</Td>
                    <Td>{s.phone ?? '—'}</Td>
                    <Td>{s.startDate ? fmtDate(s.startDate, 'd MMM yyyy') : '—'}</Td>
                    <Td align="right">{s.salary ? naira(s.salary) : '—'}</Td>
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
        {tab === 'roster' && <Roster from={from} setFrom={setFrom} staff={staff} roster={data?.roster ?? []} onChange={reload} />}
        {tab === 'leave' && <Leave data={data} onChange={reload} />}
        {tab === 'payroll' && <Payroll runs={data?.payroll ?? []} onChange={reload} />}
        {tab === 'log' && <StaffLog staff={staff} incidents={data?.incidents ?? []} onChange={reload} />}
      </div>
      {edit && <StaffModal staff={edit} onClose={() => setEdit(null)} onSaved={reload} />}
    </div>
  )
}

function Roster({ from, setFrom, staff, roster, onChange }: { from: string; setFrom: (d: string) => void; staff: StaffUser[]; roster: RosterShift[]; onChange: () => void }) {
  const run = useHotel((s) => s.run)
  const days = dateRange(from, 14)
  const map = useMemo(() => new Map(roster.map((r) => [`${r.staffId}|${r.date}`, r.shift])), [roster])
  const cycle = async (staffId: string, date: string) => {
    const cur = map.get(`${staffId}|${date}`) ?? 'Off'
    const next = SHIFTS[(SHIFTS.indexOf(cur) + 1) % SHIFTS.length]!
    const r = await run('roster.set', { staffId, date, shift: next })
    if (!r.ok) return toast.error('Not saved', r.error)
    onChange()
  }
  return (
    <Panel
      title="Duty roster · tap a cell to change the shift"
      actions={
        <>
          <Button size="sm" onClick={() => setFrom(shift(from, -7))}>
            Previous
          </Button>
          <Button size="sm" onClick={() => setFrom(shift(from, 7))}>
            Next
          </Button>
        </>
      }
    >
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full border-collapse text-xs" style={{ minWidth: 1100 }}>
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-48 border-b border-line bg-sunken px-3 py-2 text-left font-semibold text-ink-3">Staff</th>
              {days.map((d) => (
                <th key={d} className="border-b border-l border-line bg-sunken px-1 py-2 font-medium text-ink-2">
                  {fmtDate(d, 'EEE d')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="sticky left-0 z-10 border-b border-line bg-surface px-3 py-1.5">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-[11px] text-ink-3">{s.department}</div>
                </td>
                {days.map((d) => {
                  const sh = map.get(`${s.id}|${d}`)
                  return (
                    <td key={d} className="border-b border-l border-line p-1">
                      <button type="button" onClick={() => cycle(s.id, d)} className={cn('h-8 w-full rounded-md text-[11px] font-medium', sh ? SHIFT_STYLE[sh] : 'text-ink-3 hover:bg-sunken')}>
                        {sh ?? '—'}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function Leave({ data, onChange }: { data: Data | null; onChange: () => void }) {
  const run = useHotel((s) => s.run)
  const look = useLookups()
  return (
    <Panel icon={PlaneIcon} title="Leave requests" subtitle="Staff request leave from My account. Approved leave clears their roster.">
      <Table minWidth={720}>
        <thead>
          <tr>
            <Th>Staff</Th>
            <Th>Type</Th>
            <Th>Dates</Th>
            <Th>Reason</Th>
            <Th>Status</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {(data?.leave ?? []).map((l) => (
            <tr key={l.id}>
              <Td className="font-medium">{data?.staff.find((s) => s.id === l.staffId)?.name ?? look.actor(l.staffId)}</Td>
              <Td>{l.kind}</Td>
              <Td className="whitespace-nowrap">
                {fmtDate(l.start)} – {fmtDate(l.end)}
              </Td>
              <Td className="text-ink-2">{l.reason}</Td>
              <Td>
                <Badge tone={l.status === 'approved' ? 'ok' : l.status === 'rejected' ? 'danger' : 'warn'}>{l.status}</Badge>
              </Td>
              <Td className="text-right whitespace-nowrap">
                {l.status === 'pending' && (
                  <>
                    <Button size="sm" variant="primary" onClick={async () => { const r = await run('leave.decide', { id: l.id, approve: true }); if (r.ok) { toast.success('Leave approved'); onChange() } else toast.error('Not saved', r.error) }}>
                      <Check className="size-3.5" /> Approve
                    </Button>{' '}
                    <Button size="sm" variant="ghost" onClick={async () => { const r = await run('leave.decide', { id: l.id, approve: false }); if (r.ok) onChange() }}>
                      <X className="size-3.5" /> Reject
                    </Button>
                  </>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}

function Payroll({ runs, onChange }: { runs: PayrollRun[]; onChange: () => void }) {
  const today = useToday()
  const run = useHotel((s) => s.run)
  const hotel = useHotelProfile()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [slip, setSlip] = useState<{ run: PayrollRun; line: PayrollRun['lines'][number] } | null>(null)
  return (
    <div className="space-y-4">
      <Panel icon={BanknoteIcon} title="Prepare payroll" subtitle="Basic + 10% allowances, less 8% pension and PAYE (estimated). Review before approving." bodyClassName="flex flex-wrap items-end gap-3 p-4">
        <Field label="Month">
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-44" />
        </Field>
        <Button
          variant="primary"
          onClick={async () => {
            const r = await run('payroll.generate', { month })
            if (!r.ok) return toast.error('Not prepared', r.error)
            toast.success(`Payroll for ${month} prepared`)
            onChange()
          }}
        >
          Prepare payroll
        </Button>
      </Panel>
      {runs.map((p) => (
        <Panel
          key={p.id}
          title={`Payroll · ${fmtDate(`${p.month}-01`, 'MMMM yyyy')}`}
          subtitle={`${p.lines.length} employees · net ${naira(p.lines.reduce((s, l) => s + l.net, 0))}`}
          actions={p.status === 'approved' ? <Badge tone="ok">Approved</Badge> : <Button size="sm" variant="primary" onClick={async () => { const r = await run('payroll.approve', { id: p.id }); if (r.ok) { toast.success('Payroll approved', 'Posted to expenses.'); onChange() } else toast.error('Not approved', r.error) }}>Approve</Button>}
        >
          <Table minWidth={720}>
            <thead>
              <tr>
                <Th>Employee</Th>
                <Th align="right">Basic</Th>
                <Th align="right">Allowances</Th>
                <Th align="right">Deductions</Th>
                <Th align="right">Net pay</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {p.lines.map((l) => (
                <tr key={l.staffId}>
                  <Td>{l.name}</Td>
                  <Td align="right">{naira(l.basic)}</Td>
                  <Td align="right">{naira(l.allowances)}</Td>
                  <Td align="right">{naira(-l.deductions)}</Td>
                  <Td align="right" className="font-medium">
                    {naira(l.net)}
                  </Td>
                  <Td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setSlip({ run: p, line: l })}>
                      Payslip
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      ))}
      {slip && (
        <Modal open onClose={() => setSlip(null)} size="sm" title="Payslip" footer={<Button variant="primary" onClick={() => window.print()}><Printer className="size-4" />Print</Button>}>
          <div className="print-area rounded-lg border border-line bg-white p-5 text-[13px] text-[#17140e]">
            <div className="font-display text-xl">{hotel.name}</div>
            <div className="text-xs text-[#5a5345]">Payslip · {fmtDate(`${slip.run.month}-01`, 'MMMM yyyy')}</div>
            <div className="mt-4 font-medium">{slip.line.name}</div>
            <dl className="mt-3 space-y-1">
              <div className="flex justify-between"><dt>Basic salary</dt><dd className="num">{naira(slip.line.basic)}</dd></div>
              <div className="flex justify-between"><dt>Allowances</dt><dd className="num">{naira(slip.line.allowances)}</dd></div>
              <div className="flex justify-between"><dt>Pension & PAYE</dt><dd className="num">{naira(-slip.line.deductions)}</dd></div>
              <div className="flex justify-between border-t border-[#17140e] pt-1 font-semibold"><dt>Net pay</dt><dd className="num">{naira(slip.line.net)}</dd></div>
            </dl>
          </div>
        </Modal>
      )}
    </div>
  )
}

function StaffLog({ staff, incidents, onChange }: { staff: StaffUser[]; incidents: Incident[]; onChange: () => void }) {
  const run = useHotel((s) => s.run)
  const today = useToday()
  const look = useLookups()
  const [f, setF] = useState({ staffId: staff[0]?.id ?? '', kind: 'Commendation' as Incident['kind'], note: '' })
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel icon={NotebookPenIcon} title="Staff log" subtitle="Commendations, warnings and incidents">
        <ul className="divide-y divide-line">
          {incidents.map((i) => (
            <li key={i.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <Badge tone={i.kind === 'Commendation' ? 'ok' : i.kind === 'Warning' ? 'warn' : 'danger'}>{i.kind}</Badge>
                <span className="font-medium">{staff.find((s) => s.id === i.staffId)?.name ?? 'General'}</span>
                <span className="ml-auto text-xs text-ink-3">
                  {fmtDate(i.date, 'd MMM yyyy')} · {look.actor(i.by)}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-ink-2">{i.note}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel icon={PlusIcon} title="Add an entry" bodyClassName="space-y-3 p-4">
        <Field label="Staff member">
          <Select value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value })}>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Incident['kind'] })}>
            <option>Commendation</option>
            <option>Warning</option>
            <option>Incident</option>
          </Select>
        </Field>
        <Field label="Note">
          <Textarea rows={4} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        <Button
          variant="primary"
          className="w-full"
          disabled={f.note.length < 3}
          onClick={async () => {
            const r = await run('entity.save', { entity: 'incident', data: { ...f, date: today } })
            if (!r.ok) return toast.error('Not saved', r.error)
            toast.success('Entry added')
            setF({ ...f, note: '' })
            onChange()
          }}
        >
          Save entry
        </Button>
      </Panel>
    </div>
  )
}
