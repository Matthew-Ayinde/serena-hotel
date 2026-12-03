'use client'

import { Building2Icon, CalendarXIcon, Check, ClockIcon, Database, DatabaseBackupIcon, GemIcon, KeyRound, Lock, LockKeyholeIcon, Mail, MailIcon, PercentIcon, Plus, RotateCcw, ShieldCheckIcon, UserCogIcon, WineIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Avatar, Badge, Button, Callout, Checkbox, Field, Input, Panel, PageHeader, Switch, Table, Tabs, Td, Th } from '@/components/ui'
import { fmtDateTime } from '@/lib/dates'
import { naira } from '@/lib/format'
import { withTaxes } from '@/lib/pricing'
import { ROLE_LABEL, SCREENS, SCREEN_LABELS } from '@/lib/permissions'
import type { HotelProfile, Role, StaffUser } from '@/lib/types'
import { ROLES } from '@/lib/types'
import { useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { StaffModal } from '@/components/staff/staff-modal'

type Tab = 'property' | 'policies' | 'roles' | 'staff' | 'security' | 'data'

export default function Settings() {
  const [tab, setTab] = useState<Tab>('property')
  return (
    <div className="mx-auto max-w-[1300px]">
      <PageHeader title="Settings" description="Property details, taxes and policies, who can see what, staff accounts and security. Every change is logged." />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'property', label: 'Property' }, { value: 'policies', label: 'Taxes & policies' }, { value: 'roles', label: 'Roles & permissions' }, { value: 'staff', label: 'Staff accounts' }, { value: 'security', label: 'Approvals & security' }, { value: 'data', label: 'Email & data' }]} />
      <div className="mt-5">
        {tab === 'property' && <Property />}
        {tab === 'policies' && <Policies />}
        {tab === 'roles' && <Roles />}
        {tab === 'staff' && <Staff />}
        {tab === 'security' && <Security />}
        {tab === 'data' && <DataTab />}
      </div>
    </div>
  )
}

const FIELDS: [keyof HotelProfile, string, string?][] = [
  ['name', 'Hotel name', 'Shown on invoices, the website and emails'],
  ['shortName', 'Short name', 'Used in the staff sidebar'],
  ['tagline', 'Location line'],
  ['city', 'City'],
  ['address', 'Address'],
  ['phone', 'Reservations phone'],
  ['whatsapp', 'WhatsApp number'],
  ['email', 'Reservations email'],
  ['website', 'Website'],
  ['tin', 'Tax ID (TIN)', 'Printed on tax invoices'],
  ['rcNumber', 'CAC registration number'],
  ['mapQuery', 'Map location', 'Used for the Google map on the Contact page'],
  ['checkInTime', 'Check-in from'],
  ['checkOutTime', 'Check-out by'],
]

function Property() {
  const hotel = useHotel((s) => s.settings!.hotel)
  const run = useHotel((s) => s.run)
  const [f, setF] = useState<HotelProfile>(hotel)
  const changed = useMemo(() => Object.fromEntries(Object.entries(f).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(hotel[k as keyof HotelProfile]))), [f, hotel])
  const dirty = Object.keys(changed).length > 0
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel icon={Building2Icon} title="Property details" bodyClassName="p-4">
        <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
          {FIELDS.map(([k, label, hint]) => (
            <Field key={k} label={label} hint={hint} className={k === 'address' ? 'sm:col-span-2' : ''}>
              <Input type={k.endsWith('Time') ? 'time' : 'text'} value={String(f[k] ?? '')} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <div className="grid-cols-1 mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
          <Field label="Bank">
            <Input value={f.bank.name} onChange={(e) => setF({ ...f, bank: { ...f.bank, name: e.target.value } })} />
          </Field>
          <Field label="Account number">
            <Input value={f.bank.account} onChange={(e) => setF({ ...f, bank: { ...f.bank, account: e.target.value } })} />
          </Field>
          <Field label="Account name">
            <Input value={f.bank.accountName} onChange={(e) => setF({ ...f, bank: { ...f.bank, accountName: e.target.value } })} />
          </Field>
        </div>
        <div className="grid-cols-1 mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          {(['instagram', 'facebook', 'x', 'tripadvisor'] as const).map((k) => (
            <Field key={k} label={k === 'x' ? 'X (Twitter)' : k[0]!.toUpperCase() + k.slice(1)}>
              <Input value={f.social[k] ?? ''} onChange={(e) => setF({ ...f, social: { ...f.social, [k]: e.target.value } })} placeholder="https://" />
            </Field>
          ))}
        </div>
        <div className="mt-5 flex gap-2">
          <Button
            variant="primary"
            disabled={!dirty || !f.name.trim()}
            onClick={async () => {
              const r = await run('settings.hotel', { patch: changed })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Property settings saved', 'Invoices, emails, the website and staff screens now use the new details.')
            }}
          >
            Save changes
          </Button>
          {dirty && <Button onClick={() => setF(hotel)}>Discard</Button>}
        </div>
      </Panel>
      <Callout tone="info" title="Where these appear" className="h-fit">
        The hotel name, address, phone and email appear on the public website, booking confirmations, invoices, receipts and every email the system sends.
      </Callout>
    </div>
  )
}

function Policies() {
  const s = useHotel((x) => x.settings!)
  const run = useHotel((x) => x.run)
  const [f, setF] = useState({
    service: String(s.serviceRate * 100),
    vat: String(s.vatRate * 100),
    levy: String(s.levyRate * 100),
    freeHours: String(s.cancellation.freeHours),
    feeNights: String(s.cancellation.feeNights),
    late: String(s.fees.lateCheckout),
    early: String(s.fees.earlyCheckin),
    ppk: String(s.loyalty.pointsPerThousand),
    npp: String(s.loyalty.nairaPerPoint),
    hh: s.pos.happyHour,
  })
  const save = async () => {
    const r = await run('settings.policies', {
      serviceRate: Number(f.service) / 100,
      vatRate: Number(f.vat) / 100,
      levyRate: Number(f.levy) / 100,
      cancellation: { freeHours: Number(f.freeHours), feeNights: Number(f.feeNights) },
      fees: { lateCheckout: Number(f.late), earlyCheckin: Number(f.early) },
      loyalty: { pointsPerThousand: Number(f.ppk), nairaPerPoint: Number(f.npp) },
      pos: { happyHour: { ...f.hh, percent: Number(f.hh.percent) } },
    })
    if (!r.ok) return toast.error('Not saved', r.error)
    toast.success('Policies saved', 'New rates apply to new charges, quotes and bookings straight away.')
  }
  const num = (v: string) => v.replace(/[^\d.]/g, '')
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
      <Panel icon={PercentIcon} title="Taxes and charges" subtitle="Applied to every folio, quote and receipt" bodyClassName="grid gap-3 p-4 sm:grid-cols-3">
        <Field label="Service charge (%)">
          <Input value={f.service} onChange={(e) => setF({ ...f, service: num(e.target.value) })} />
        </Field>
        <Field label="VAT (%)" hint="On net + service">
          <Input value={f.vat} onChange={(e) => setF({ ...f, vat: num(e.target.value) })} />
        </Field>
        <Field label="Consumption levy (%)" hint="0 if not charged">
          <Input value={f.levy} onChange={(e) => setF({ ...f, levy: num(e.target.value) })} />
        </Field>
      </Panel>
      <Panel icon={CalendarXIcon} title="Cancellation policy" bodyClassName="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Free cancellation until (hours before arrival)">
          <Input value={f.freeHours} onChange={(e) => setF({ ...f, freeHours: num(e.target.value) })} />
        </Field>
        <Field label="Late cancellation fee (nights)">
          <Input value={f.feeNights} onChange={(e) => setF({ ...f, feeNights: num(e.target.value) })} />
        </Field>
      </Panel>
      <Panel icon={ClockIcon} title="Early and late fees" bodyClassName="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Late check-out (₦)">
          <Input value={f.late} onChange={(e) => setF({ ...f, late: num(e.target.value) })} />
        </Field>
        <Field label="Early check-in (₦)">
          <Input value={f.early} onChange={(e) => setF({ ...f, early: num(e.target.value) })} />
        </Field>
      </Panel>
      <Panel icon={GemIcon} title="Loyalty programme" bodyClassName="grid gap-3 p-4 sm:grid-cols-2">
        <Field label="Points per ₦1,000 spent">
          <Input value={f.ppk} onChange={(e) => setF({ ...f, ppk: num(e.target.value) })} />
        </Field>
        <Field label="Value of one point (₦)">
          <Input value={f.npp} onChange={(e) => setF({ ...f, npp: num(e.target.value) })} />
        </Field>
      </Panel>
      <Panel icon={WineIcon} title="Happy hour" subtitle="Applied automatically to bar items on the till" bodyClassName="grid gap-3 p-4 sm:grid-cols-4 sm:items-end">
        <Checkbox checked={f.hh.enabled} onChange={(v) => setF({ ...f, hh: { ...f.hh, enabled: v } })} label="On" />
        <Field label="From">
          <Input type="time" value={f.hh.start} onChange={(e) => setF({ ...f, hh: { ...f.hh, start: e.target.value } })} />
        </Field>
        <Field label="To">
          <Input type="time" value={f.hh.end} onChange={(e) => setF({ ...f, hh: { ...f.hh, end: e.target.value } })} />
        </Field>
        <Field label="% off">
          <Input value={String(f.hh.percent)} onChange={(e) => setF({ ...f, hh: { ...f.hh, percent: Number(num(e.target.value)) } })} />
        </Field>
      </Panel>
      <div className="lg:col-span-2">
        <Button variant="primary" onClick={save}>
          Save policies
        </Button>
        <span className="ml-3 text-xs text-ink-3">Example: a ₦100,000 bill becomes {naira(withTaxes(100000, { serviceRate: Number(f.service) / 100, vatRate: Number(f.vat) / 100, levyRate: Number(f.levy) / 100 }).total)} with these rates.</span>
      </div>
    </div>
  )
}

function Roles() {
  const perms = useHotel((s) => s.settings!.permissions)
  const run = useHotel((s) => s.run)
  const roles = ROLES.filter((r) => r !== 'manager')
  return (
    <Panel icon={LockKeyholeIcon} title="Who can open each screen" subtitle="Managers always have full access. Unticking a screen hides it from that role's menu and blocks the page.">
      <Table minWidth={900}>
        <thead>
          <tr>
            <Th>Screen</Th>
            <Th align="center">{ROLE_LABEL.manager}</Th>
            {roles.map((r) => (
              <Th key={r} align="center">
                {ROLE_LABEL[r]}
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SCREENS.map((s) => (
            <tr key={s}>
              <Td className="font-medium">{SCREEN_LABELS[s]}</Td>
              <Td align="center">
                <Check className="mx-auto size-4 text-ink-3" aria-label="Always allowed" />
              </Td>
              {roles.map((r) => (
                <Td key={r} align="center">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--gold)]"
                    aria-label={`${ROLE_LABEL[r]} can open ${SCREEN_LABELS[s]}`}
                    checked={(perms[s] ?? []).includes(r)}
                    onChange={async (e) => {
                      const res = await run('settings.permission', { screen: s, role: r, allowed: e.target.checked })
                      if (!res.ok) return toast.error('Not saved', res.error)
                      toast.success(e.target.checked ? 'Access granted' : 'Access removed', `${ROLE_LABEL[r]} · ${SCREEN_LABELS[s]}. Applies on their next click.`)
                    }}
                  />
                </Td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}

function Staff() {
  const staff = useHotel((s) => s.staff)
  const twoFactor = useHotel((s) => s.settings!.security.twoFactorRoles)
  const run = useHotel((s) => s.run)
  const me = useUser()!
  const [edit, setEdit] = useState<Partial<StaffUser> | null>(null)
  const [secret, setSecret] = useState<{ title: string; value: string; note: string } | null>(null)
  return (
    <Panel icon={UserCogIcon} title="Staff accounts" subtitle="Each person signs in with their own email and password. Sensitive roles also enter a 6-digit code sent by email." actions={<Button size="sm" variant="primary" onClick={() => setEdit({ role: 'frontdesk', active: true })}><Plus className="size-3.5" />Add staff</Button>}>
      <Table minWidth={900}>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Role</Th>
            <Th>Email code</Th>
            <Th>Last sign-in</Th>
            <Th>Status</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {[...staff].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)).map((s) => (
            <tr key={s.id}>
              <Td>
                <span className="flex items-center gap-2.5">
                  <Avatar initials={s.initials} size="sm" tone={s.role === 'manager' ? 'gold' : 'dark'} />
                  <span>
                    <span className="block font-medium">{s.name}</span>
                    <span className="block text-xs text-ink-3">{s.email}</span>
                  </span>
                </span>
              </Td>
              <Td>
                {ROLE_LABEL[s.role]}
                <div className="text-xs text-ink-3">{s.title}</div>
              </Td>
              <Td>{twoFactor.includes(s.role) ? <Badge tone="ok" dot>Required</Badge> : <Badge>Optional</Badge>}</Td>
              <Td className="text-xs text-ink-2">{s.lastLoginAt ? fmtDateTime(s.lastLoginAt) : 'Never'}</Td>
              <Td>{!s.active ? <Badge>Deactivated</Badge> : s.mustChangePassword ? <Badge tone="warn">Password not set</Badge> : <Badge tone="ok">Active</Badge>}</Td>
              <Td className="text-right whitespace-nowrap">
                <Button size="sm" variant="ghost" onClick={() => setEdit(s)}>
                  Edit
                </Button>
                {s.id !== me.id && s.active && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const r = await run<{ tempPassword: string }>('staff.resetPassword', { id: s.id })
                      if (!r.ok) return toast.error('Not reset', r.error)
                      setSecret({ title: `New temporary password for ${s.name}`, value: r.tempPassword, note: `Also emailed to ${s.email}. They are signed out everywhere and must choose a new password.` })
                    }}
                  >
                    <RotateCcw className="size-3.5" /> Reset password
                  </Button>
                )}
                {s.role === 'manager' && s.active && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const r = await run<{ pin: string }>('staff.generatePin', { id: s.id })
                      if (!r.ok) return toast.error('Not generated', r.error)
                      setSecret({ title: `Approval PIN for ${s.name}`, value: r.pin, note: 'Give it to them in person. It is shown only once and replaces any previous PIN.' })
                    }}
                  >
                    <KeyRound className="size-3.5" /> {s.hasPin ? 'New PIN' : 'Generate PIN'}
                  </Button>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {edit && <StaffModal staff={edit} onClose={() => setEdit(null)} />}
      {secret && (
        <Modal open onClose={() => setSecret(null)} size="sm" title={secret.title} footer={<Button variant="primary" onClick={() => setSecret(null)}>Done</Button>}>
          <div className="rounded-xl bg-gold-soft py-5 text-center font-mono text-2xl font-semibold tracking-[0.3em] text-gold-ink">{secret.value}</div>
          <p className="mt-3 text-[13px] text-ink-2">{secret.note}</p>
        </Modal>
      )}
    </Panel>
  )
}

function Security() {
  const s = useHotel((x) => x.settings!)
  const run = useHotel((x) => x.run)
  const [sec, setSec] = useState({ hours: String(s.security.sessionHours), idle: String(s.security.idleMinutes), roles: s.security.twoFactorRoles })
  const toggle = async (key: 'voidNeedsApproval' | 'discountNeedsApproval' | 'refundNeedsApproval', v: boolean) => {
    const r = await run('settings.approvals', { [key]: v })
    if (!r.ok) return toast.error('Not saved', r.error)
    toast.success('Approval rule changed', 'Logged in the audit trail.')
  }
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
      <Panel icon={ShieldCheckIcon} title="Approval rules" subtitle="Actions that need a manager's personal PIN when done by other staff">
        <ul className="divide-y divide-line">
          {(
            [
              ['voidNeedsApproval', 'Voiding a charge or a till check', 'A manager enters their PIN before a charge is removed from a guest bill.'],
              ['discountNeedsApproval', 'Giving a discount on a folio', 'Discounts are logged with the approving manager.'],
              ['refundNeedsApproval', 'Issuing a refund', 'Money going back to a guest always has a second person.'],
            ] as const
          ).map(([k, title, body]) => (
            <li key={k} className="flex items-start justify-between gap-4 px-4 py-3">
              <div>
                <div className="text-[13px] font-medium">{title}</div>
                <div className="text-xs text-ink-3">{body}</div>
              </div>
              <Switch checked={s.approvals[k]} onChange={(v) => toggle(k, v)} label={title} />
            </li>
          ))}
          {[
            ['Booking a blacklisted guest needs a manager', 'Front desk sees the reason and can’t save the booking.'],
            ['Checking out with a balance is blocked', 'The bill must be settled, or moved to a company account, before check-out.'],
          ].map(([title, body]) => (
            <li key={title} className="flex items-start justify-between gap-4 px-4 py-3">
              <div>
                <div className="text-[13px] font-medium">{title}</div>
                <div className="text-xs text-ink-3">{body}</div>
              </div>
              <Lock className="mt-1 size-4 text-ink-3" />
            </li>
          ))}
        </ul>
      </Panel>
      <Panel icon={ShieldCheckIcon} title="Sign-in policy" bodyClassName="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Session length (hours)" hint="Staff sign in again after this">
            <Input value={sec.hours} onChange={(e) => setSec({ ...sec, hours: e.target.value.replace(/\D/g, '') })} />
          </Field>
          <Field label="Idle sign-out (minutes)" hint="For shared front-desk computers">
            <Input value={sec.idle} onChange={(e) => setSec({ ...sec, idle: e.target.value.replace(/\D/g, '') })} />
          </Field>
        </div>
        <div>
          <div className="mb-2 text-xs font-medium text-ink-2">Roles that must enter an email code at sign-in</div>
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <Checkbox key={r} checked={sec.roles.includes(r)} onChange={(v) => setSec({ ...sec, roles: v ? [...sec.roles, r] : sec.roles.filter((x) => x !== r) })} label={ROLE_LABEL[r] as string} />
            ))}
          </div>
        </div>
        <Button
          variant="primary"
          onClick={async () => {
            const r = await run('settings.security', { sessionHours: Number(sec.hours), idleMinutes: Number(sec.idle), twoFactorRoles: sec.roles as Role[] })
            if (!r.ok) return toast.error('Not saved', r.error)
            toast.success('Sign-in policy saved', 'Applies to new sign-ins.')
          }}
        >
          Save sign-in policy
        </Button>
      </Panel>
    </div>
  )
}

function DataTab() {
  const s = useHotel((x) => x.settings!)
  const run = useHotel((x) => x.run)
  const [notify, setNotify] = useState(s.notifyEmail)
  const [daily, setDaily] = useState(s.dailyReportEmail)
  return (
    <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
      <Panel icon={MailIcon} title="Email" subtitle="Sent through the hotel's Gmail account (set in the server environment)" bodyClassName="space-y-4 p-4">
        <Field label="Hotel inbox for alerts" hint="Website enquiries, new online bookings, maintenance alerts and the daily report">
          <Input type="email" value={notify} onChange={(e) => setNotify(e.target.value)} />
        </Field>
        <Checkbox checked={daily} onChange={setDaily} label="Email the daily revenue report after each night audit" />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('settings.policies', { notifyEmail: notify, dailyReportEmail: daily })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Email settings saved')
            }}
          >
            Save
          </Button>
          <Button
            onClick={async () => {
              const r = await run<{ simulated?: boolean; to: string }>('system.testEmail', {})
              if (!r.ok) return toast.error('Test email failed', r.error)
              toast.success(r.simulated ? 'Email not configured yet' : 'Test email sent', r.simulated ? 'SMTP settings are missing, so the email was written to the server log.' : `Check ${r.to}.`)
            }}
          >
            <Mail className="size-4" /> Send test email
          </Button>
        </div>
      </Panel>
      <Panel icon={DatabaseBackupIcon} title="Backup" subtitle="The database is backed up daily by MongoDB Atlas. You can also download a copy at any time." bodyClassName="space-y-3 p-4">
        <p className="text-[13px] text-ink-2">The export contains every booking, guest, bill, setting and audit entry as JSON. Passwords and PINs are never included. Keep the file somewhere safe: it holds personal data covered by the NDPA.</p>
        <a href="/api/staff/query?type=export" download>
          <Button>
            <Database className="size-4" /> Download full backup
          </Button>
        </a>
      </Panel>
    </div>
  )
}
