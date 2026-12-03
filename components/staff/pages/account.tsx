'use client'

import { CalendarDaysIcon, KeyRound, KeyRoundIcon, PlaneIcon, ShieldCheck, UserRoundIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Avatar, Badge, Button, Callout, Field, Input, Panel, PageHeader, Select, Table, Td, Th } from '@/components/ui'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { ROLE_LABEL, homeFor } from '@/lib/permissions'
import type { LeaveRequest, RosterShift } from '@/lib/types'
import { useQuery, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

export default function Account() {
  const user = useUser()!
  const router = useRouter()
  const perms = useHotel((s) => s.settings?.permissions)
  const load = useHotel((s) => s.load)
  const run = useHotel((s) => s.run)
  const today = useToday()
  const forced = !!user.mustChangePassword
  const [pw, setPw] = useState({ current: '', next: '', repeat: '' })
  const [pwError, setPwError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [pin, setPin] = useState({ a: '', b: '' })
  const mine = useQuery<{ roster: RosterShift[]; leave: LeaveRequest[] }>({ type: 'hr' })
  const [leave, setLeave] = useState({ kind: 'Annual', start: today, end: today, reason: '' })

  const changePassword = async () => {
    if (pw.next !== pw.repeat) return setPwError('The new passwords don’t match.')
    setBusy(true)
    const res = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current: pw.current, next: pw.next }) }).then((r) => r.json()).catch(() => ({ ok: false, error: 'Network error' }))
    setBusy(false)
    if (!res.ok) return setPwError(res.error)
    setPwError(undefined)
    setPw({ current: '', next: '', repeat: '' })
    toast.success('Password changed', 'You stay signed in here. Other devices were signed out.')
    await load()
    if (forced) router.replace(homeFor(perms, user.role))
  }

  const myRoster = (mine.data?.roster ?? []).filter((r) => r.staffId === user.id && r.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7)
  const myLeave = (mine.data?.leave ?? []).filter((l) => l.staffId === user.id)

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="My account" description="Your password, approval PIN, roster and leave." />
      {forced && (
        <Callout tone="gold" icon={<ShieldCheck className="size-4" />} title="Choose your own password to continue" className="mb-5">
          You signed in with a temporary password. Pick a new one that only you know.
        </Callout>
      )}
      <div className="grid-cols-1 grid gap-4 md:grid-cols-2">
        <Panel icon={UserRoundIcon} title="Profile" bodyClassName="flex items-center gap-4 p-4">
          <Avatar initials={user.initials} size="xl" tone={user.role === 'manager' ? 'gold' : 'dark'} />
          <div className="min-w-0 text-[13px]">
            <div className="text-[15px] font-semibold">{user.name}</div>
            <div className="text-ink-2">{user.title}</div>
            <div className="truncate text-ink-3">{user.email}</div>
            <div className="mt-1">
              <Badge>{ROLE_LABEL[user.role]}</Badge>
            </div>
            {user.lastLoginAt && <div className="mt-1 text-xs text-ink-3">Last sign-in {fmtDateTime(user.lastLoginAt)}</div>}
          </div>
        </Panel>
        <Panel icon={KeyRoundIcon} title="Change password" bodyClassName="space-y-3 p-4">
          <Field label={forced ? 'Temporary password' : 'Current password'}>
            <Input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          </Field>
          <Field label="New password" hint="At least 8 characters, with letters and a number">
            <Input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
          </Field>
          <Field label="Repeat new password" error={pwError}>
            <Input type="password" autoComplete="new-password" value={pw.repeat} onChange={(e) => setPw({ ...pw, repeat: e.target.value })} />
          </Field>
          <Button variant="primary" loading={busy} disabled={!pw.current || pw.next.length < 8} onClick={changePassword}>
            Save new password
          </Button>
        </Panel>
        {user.role === 'manager' && !forced && (
          <Panel icon={KeyRoundIcon} title="Approval PIN" subtitle="Front-desk and restaurant staff ask you to enter this to approve voids, discounts and refunds" bodyClassName="space-y-3 p-4">
            <div className="flex items-center gap-2 text-[13px]">
              <KeyRound className="size-4 text-gold-ink" /> {user.hasPin ? 'You have a PIN set.' : 'You have not set a PIN yet.'}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="New PIN (4–6 digits)">
                <Input type="password" inputMode="numeric" maxLength={6} value={pin.a} onChange={(e) => setPin({ ...pin, a: e.target.value.replace(/\D/g, '') })} className="tracking-[0.3em]" />
              </Field>
              <Field label="Repeat PIN" error={pin.b && pin.a !== pin.b ? "Doesn't match" : undefined}>
                <Input type="password" inputMode="numeric" maxLength={6} value={pin.b} onChange={(e) => setPin({ ...pin, b: e.target.value.replace(/\D/g, '') })} className="tracking-[0.3em]" />
              </Field>
            </div>
            <Button
              variant="primary"
              disabled={pin.a.length < 4 || pin.a !== pin.b}
              onClick={async () => {
                const r = await run('me.setPin', { pin: pin.a })
                if (!r.ok) return toast.error('PIN not changed', r.error)
                setPin({ a: '', b: '' })
                toast.success('Approval PIN saved', 'The old PIN stops working straight away.')
              }}
            >
              Save PIN
            </Button>
          </Panel>
        )}
        {!forced && (
          <Panel icon={CalendarDaysIcon} title="My roster · next 7 days">
            <ul className="divide-y divide-line">
              {myRoster.map((r) => (
                <li key={r.id} className="flex justify-between px-4 py-2 text-[13px]">
                  <span>{fmtDate(r.date, 'EEEE d MMM')}</span>
                  <Badge tone={r.shift === 'Off' ? 'neutral' : 'gold'}>{r.shift}</Badge>
                </li>
              ))}
              {!myRoster.length && <li className="px-4 py-6 text-center text-xs text-ink-3">No shifts published yet.</li>}
            </ul>
          </Panel>
        )}
        {!forced && (
          <Panel icon={PlaneIcon} title="Request leave" className="md:col-span-2" bodyClassName="p-4">
            <div className="grid-cols-1 grid gap-3 sm:grid-cols-[150px_150px_150px_1fr_auto] sm:items-end">
              <Field label="Type">
                <Select value={leave.kind} onChange={(e) => setLeave({ ...leave, kind: e.target.value })}>
                  {['Annual', 'Sick', 'Compassionate', 'Unpaid'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </Select>
              </Field>
              <Field label="From">
                <Input type="date" value={leave.start} onChange={(e) => setLeave({ ...leave, start: e.target.value })} />
              </Field>
              <Field label="To">
                <Input type="date" min={leave.start} value={leave.end} onChange={(e) => setLeave({ ...leave, end: e.target.value })} />
              </Field>
              <Field label="Reason">
                <Input value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} />
              </Field>
              <Button
                variant="primary"
                onClick={async () => {
                  const r = await run('leave.request', { kind: leave.kind, start: leave.start, end: leave.end, reason: leave.reason || undefined })
                  if (!r.ok) return toast.error('Not sent', r.error)
                  toast.success('Leave requested', 'The general manager has been notified in HR.')
                  mine.reload()
                }}
              >
                Request
              </Button>
            </div>
            {myLeave.length > 0 && (
              <Table className="mt-4">
                <thead>
                  <tr>
                    <Th>Type</Th>
                    <Th>Dates</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {myLeave.map((l) => (
                    <tr key={l.id}>
                      <Td>{l.kind}</Td>
                      <Td>
                        {fmtDate(l.start)} – {fmtDate(l.end)}
                      </Td>
                      <Td>
                        <Badge tone={l.status === 'approved' ? 'ok' : l.status === 'rejected' ? 'danger' : 'warn'}>{l.status}</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}
