'use client'

import { ArrowLeft, Ban, BedDoubleIcon, Crown, Download, GitMerge, GlobeIcon, HeartIcon, HistoryIcon, MessageSquareIcon, MoonIcon, Pencil, PhoneIcon, Plus, ShieldCheck, ShieldCheckIcon, Star, StickyNoteIcon, Trash2, TriangleAlert, WalletIcon, X } from 'lucide-react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Avatar, Badge, Button, Callout, Checkbox, EmptyState, Field, Input, KeyValue, Panel, Stat, StatGrid, Table, Td, Textarea, Th, cn } from '@/components/ui'
import { fmtDate, nightsBetween } from '@/lib/dates'
import { maskId, naira, nairaCompact, plural } from '@/lib/format'
import { guestStats, loyaltyTier } from '@/lib/guests'
import { folioTotals, stayQuote } from '@/lib/pricing'
import type { Charge, Guest, GuestRequest, Payment, Reservation, Survey } from '@/lib/types'
import { downloadJson } from '@/lib/csv'
import { useLookups, useQuery, useTaxes, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { ReservationDrawer } from './reservation-drawer'
import { ResStatusBadge, SourceLabel, VipMark } from './status'

type Dup = Guest & { bookings: number }
type Bundle = { guest: Guest | null; reservations: Reservation[]; charges: Charge[]; payments: Payment[]; duplicates: Dup[]; surveys: Survey[]; requests: GuestRequest[] }

export function GuestProfile() {
  const { id } = useParams<{ id: string }>()
  const { data, loading, reload } = useQuery<Bundle>({ type: 'guest', id })
  const user = useUser()!
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const taxes = useTaxes()
  const router = useRouter()
  const [modal, setModal] = useState<null | 'edit' | 'blacklist' | 'merge' | 'erase'>(null)
  const [drawer, setDrawer] = useState<string | null>(null)
  const [pref, setPref] = useState('')
  const [notes, setNotes] = useState<string | null>(null)

  const g = data?.guest
  const stats = useMemo(() => (g && data ? guestStats(g, data.reservations, data.charges, data.payments, taxes) : null), [g, data, taxes])

  if (loading && !data) return <div className="h-64 animate-pulse-soft rounded-card bg-surface" />
  if (!g || !data || !stats)
    return (
      <Panel>
        <EmptyState title="Guest not found" body="This profile was merged into another one, or it doesn't exist." action={<Button onClick={() => router.push('/staff/guests')}>All guests</Button>} />
      </Panel>
    )

  const name = `${g.firstName} ${g.lastName}`
  const imported = g.stays
  const isManager = user.role === 'manager'
  const save = async (type: string, payload: unknown, ok: [string, string?]) => {
    const r = await run(type, payload)
    if (!r.ok) return toast.error('Not saved', r.error), false
    toast.success(...ok)
    reload()
    return true
  }
  const prefs = g.preferences
  const addPref = () => {
    const v = pref.trim()
    if (!v || prefs.includes(v)) return setPref('')
    save('guest.update', { id: g.id, patch: { preferences: [...prefs, v] } }, ['Preference added', v])
    setPref('')
  }

  return (
    <div className="mx-auto max-w-[1300px]">
      <Link href="/staff/guests" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink">
        <ArrowLeft className="size-3.5" /> Guests
      </Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar initials={`${g.firstName[0] ?? ''}${g.lastName[0] ?? ''}`} size="xl" tone={g.vip ? 'gold' : 'dark'} />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 font-display text-[30px] leading-tight font-medium">
              {name} {g.vip && <VipMark />}
              {g.blacklist && <Badge tone="danger">Blacklisted</Badge>}
              {stats.inHouse && <Badge tone="gold">In house · Room {look.roomNo(stats.inHouse.roomId)}</Badge>}
              {g.anonymised && <Badge>Personal data erased</Badge>}
            </h1>
            <p className="mt-1 text-[13px] text-ink-2">
              {g.nationality}
              {g.company ? ` · ${g.company}` : ''} · {plural(stats.stays, 'stay')}
              {stats.lastStay ? ` · last stayed ${fmtDate(stats.lastStay, 'd MMM yyyy')}` : ''} · <span className="inline-flex items-center gap-1"><Star className="size-3 text-gold" />{loyaltyTier(g.loyaltyPoints ?? 0)} · {(g.loyaltyPoints ?? 0).toLocaleString('en-NG')} pts</span>
            </p>
          </div>
        </div>
        {!g.anonymised && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setModal('edit')}>
              <Pencil className="size-4" /> Edit
            </Button>
            <Button onClick={() => save('guest.vip', { id: g.id, vip: !g.vip }, g.vip ? ['VIP flag removed'] : [`${g.firstName} marked as VIP`, 'Front desk and housekeeping now see the VIP flag.'])}>
              <Crown className="size-4" /> {g.vip ? 'Remove VIP' : 'Mark VIP'}
            </Button>
            {isManager &&
              (g.blacklist ? (
                <Button onClick={() => save('guest.blacklist', { id: g.id, reason: null }, ['Removed from blacklist'])}>
                  <ShieldCheck className="size-4" /> Remove from blacklist
                </Button>
              ) : (
                <Button variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setModal('blacklist')}>
                  <Ban className="size-4" /> Blacklist
                </Button>
              ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {g.blacklist && (
          <Callout tone="danger" icon={<Ban className="size-4" />} title="Do not accept bookings without a manager's approval">
            {g.blacklist.reason} · added by {look.actor(g.blacklist.by)} on {fmtDate(g.blacklist.at.slice(0, 10), 'd MMM yyyy')}
          </Callout>
        )}
        {data.duplicates.map((d) => (
          <Callout key={d.id} tone="warn" icon={<TriangleAlert className="size-4" />} title={`Possible duplicate profile: ${d.firstName} ${d.lastName} · ${d.email} · ${d.phone}`} action={<Button size="sm" onClick={() => setModal('merge')}><GitMerge className="size-3.5" />Review and merge</Button>} />
        ))}
      </div>

      <StatGrid className="my-5 grid-cols-2 lg:grid-cols-5">
        <Stat icon={BedDoubleIcon} label="Stays" value={stats.stays} sub={imported ? `${imported} from earlier records` : 'All in this system'} />
        <Stat icon={MoonIcon} label="Nights on record" value={stats.nights} />
        <Stat icon={WalletIcon} label="Spend on record" value={nairaCompact(stats.spend)} sub="Incl. service charge and VAT" />
        <Stat icon={MoonIcon} label="Average per night" value={stats.nights ? nairaCompact(stats.spend / stats.nights) : '—'} />
        <Stat icon={GlobeIcon} label="Books mostly via" value={<span className="text-lg">{stats.topSource ?? '—'}</span>} />
      </StatGrid>

      <div className="grid-cols-1 grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Panel icon={HistoryIcon} title="Stay history" subtitle={plural(data.reservations.length, 'booking')}>
            {data.reservations.length ? (
              <Table minWidth={720}>
                <thead>
                  <tr>
                    <Th>Booking</Th>
                    <Th>Dates</Th>
                    <Th>Room</Th>
                    <Th>Source</Th>
                    <Th>Status</Th>
                    <Th align="right">Total</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.reservations.map((r) => {
                    const t = folioTotals(data.charges.filter((c) => c.resId === r.id), data.payments.filter((p) => p.resId === r.id), taxes)
                    const n = nightsBetween(r.checkIn, r.checkOut)
                    return (
                      <tr key={r.id} className="hover:bg-sunken/60">
                        <Td>
                          {r.status === 'confirmed' || r.status === 'cancelled' ? (
                            <button type="button" onClick={() => setDrawer(r.id)} className="font-medium text-gold-ink hover:underline">
                              {r.code}
                            </button>
                          ) : (
                            <Link href={`/staff/folio/${r.id}`} className="font-medium text-gold-ink hover:underline">
                              {r.code}
                            </Link>
                          )}
                        </Td>
                        <Td className="whitespace-nowrap">
                          {fmtDate(r.checkIn, 'd MMM yyyy')} – {fmtDate(r.checkOut)} <span className="text-ink-3">· {plural(n, 'night')}</span>
                        </Td>
                        <Td className="whitespace-nowrap">
                          {r.roomId ? look.roomNo(r.roomId) : '—'} <span className="text-xs text-ink-3">{look.typeName(r.typeId)}</span>
                        </Td>
                        <Td>
                          <SourceLabel source={r.source} />
                        </Td>
                        <Td>
                          <ResStatusBadge status={r.status} />
                        </Td>
                        <Td align="right">{r.status === 'cancelled' ? '—' : naira(r.status === 'confirmed' ? stayQuote(r.rate, n, taxes).total : t.total)}</Td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No bookings in this system yet" body={imported ? `${plural(imported, 'earlier stay')} imported from the old records.` : undefined} />
            )}
          </Panel>
          {(data.surveys.length > 0 || data.requests.length > 0) && (
            <Panel icon={MessageSquareIcon} title="Feedback & requests">
              <ul className="divide-y divide-line">
                {data.surveys.map((s) => (
                  <li key={s.id} className="px-4 py-3 text-[13px]">
                    <div className="flex items-center gap-2">
                      <span className="text-gold">{'★'.repeat(s.overall)}<span className="text-line-strong">{'★'.repeat(5 - s.overall)}</span></span>
                      <span className="text-xs text-ink-3">Survey · {fmtDate(s.at.slice(0, 10), 'd MMM yyyy')}</span>
                    </div>
                    {s.comment && <p className="mt-1 text-ink-2">“{s.comment}”</p>}
                  </li>
                ))}
                {data.requests.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-3 text-[13px]">
                    <span>
                      <Badge tone={r.kind === 'Complaint' ? 'danger' : 'neutral'}>{r.kind}</Badge> <span className="ml-1">{r.text}</span>
                    </span>
                    <Badge tone={r.status === 'resolved' ? 'ok' : 'warn'}>{r.status.replace('_', ' ')}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-4">
          <Panel icon={PhoneIcon} title="Contact" bodyClassName="px-4 py-2">
            <dl className="divide-y divide-line">
              <KeyValue label="Phone">{g.phone}</KeyValue>
              <KeyValue label="Email">
                <span className="break-all">{g.email || '—'}</span>
              </KeyValue>
              <KeyValue label="Nationality">{g.nationality}</KeyValue>
              <KeyValue label="Company">{g.company || '—'}</KeyValue>
              <KeyValue label="ID on file">{g.idNumber ? `${g.idType} · ${maskId(g.idNumber)}` : 'Taken at check-in'}</KeyValue>
            </dl>
          </Panel>
          <Panel icon={HeartIcon} title="Preferences" subtitle="Shown to the front desk and housekeeping" bodyClassName="p-4">
            <div className="flex flex-wrap gap-1.5">
              {prefs.length ? (
                prefs.map((p) => (
                  <span key={p} className="inline-flex items-center gap-1 rounded-md bg-sunken py-0.5 pr-1 pl-2 text-xs ring-1 ring-line">
                    {p}
                    {!g.anonymised && (
                      <button type="button" aria-label={`Remove ${p}`} onClick={() => save('guest.update', { id: g.id, patch: { preferences: prefs.filter((x) => x !== p) } }, ['Preference removed'])} className="rounded p-0.5 text-ink-3 hover:text-ink">
                        <X className="size-3" />
                      </button>
                    )}
                  </span>
                ))
              ) : (
                <span className="text-xs text-ink-3">None recorded yet.</span>
              )}
            </div>
            {!g.anonymised && (
              <div className="mt-3 flex gap-2">
                <Input value={pref} onChange={(e) => setPref(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPref()} placeholder="e.g. Feather-free pillows" />
                <Button aria-label="Add preference" onClick={addPref}>
                  <Plus className="size-4" />
                </Button>
              </div>
            )}
          </Panel>
          <Panel icon={StickyNoteIcon} title="Internal notes" subtitle="Staff only. Never shown to the guest." bodyClassName="p-4">
            <Textarea rows={3} value={notes ?? g.notes ?? ''} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the next shift should know" disabled={g.anonymised} />
            <Button size="sm" className="mt-2" disabled={notes === null || notes === (g.notes ?? '')} onClick={() => save('guest.update', { id: g.id, patch: { notes: notes ?? '' } }, ['Notes saved']).then(() => setNotes(null))}>
              Save notes
            </Button>
          </Panel>
          <Panel icon={ShieldCheckIcon} title="Privacy and consent" subtitle="Nigeria Data Protection Act (NDPA)" bodyClassName="p-4 space-y-3">
            <Checkbox checked={!!g.marketing} disabled={g.anonymised} onChange={(v) => save('guest.update', { id: g.id, patch: { marketing: v } }, [v ? 'Marketing consent recorded' : 'Guest unsubscribed from marketing'])} label="Agreed to receive offers by email and WhatsApp" />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => {
                  downloadJson(`guest-data-${g.lastName.toLowerCase().replace(/\s+/g, '-')}-${g.id}.json`, { exportedAt: new Date().toISOString(), profile: g, bookings: data.reservations, charges: data.charges, payments: data.payments, surveys: data.surveys })
                  toast.success('Guest data exported', 'Everything held about this guest, as a JSON file for a subject access request.')
                }}
              >
                <Download className="size-3.5" /> Export guest data
              </Button>
              {isManager && !g.anonymised && (
                <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setModal('erase')}>
                  <Trash2 className="size-3.5" /> Erase personal data
                </Button>
              )}
            </div>
          </Panel>
        </div>
      </div>

      {modal === 'edit' && <EditModal g={g} onClose={() => setModal(null)} onSaved={reload} />}
      {modal === 'blacklist' && <BlacklistModal g={g} onClose={() => setModal(null)} onSaved={reload} />}
      {modal === 'merge' && <MergeModal g={g} bookings={data.reservations.length} dupes={data.duplicates} onClose={() => setModal(null)} />}
      {modal === 'erase' && <EraseModal g={g} active={data.reservations.some((r) => r.status === 'confirmed' || r.status === 'checked_in')} onClose={() => setModal(null)} onSaved={reload} />}
      <ReservationDrawer resId={drawer} onClose={() => setDrawer(null)} />
    </div>
  )
}

function EditModal({ g, onClose, onSaved }: { g: Guest; onClose: () => void; onSaved: () => void }) {
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ firstName: g.firstName, lastName: g.lastName, phone: g.phone, email: g.email, nationality: g.nationality, company: g.company ?? '' })
  const valid = f.firstName.trim() && f.lastName.trim() && f.phone.trim()
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit guest details"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={async () => {
              const patch: Record<string, unknown> = {}
              for (const [k, v] of Object.entries(f)) if (v !== ((g as unknown as Record<string, unknown>)[k] ?? '')) patch[k] = k === 'company' && !v ? null : v
              if (!Object.keys(patch).length) return onClose()
              const r = await run('guest.update', { id: g.id, patch })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Profile updated')
              onSaved()
              onClose()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        {(
          [
            ['firstName', 'First name'],
            ['lastName', 'Last name'],
            ['phone', 'Phone (WhatsApp)'],
            ['email', 'Email'],
            ['nationality', 'Nationality'],
            ['company', 'Company (bill-to account)'],
          ] as const
        ).map(([k, label]) => (
          <Field key={k} label={label}>
            <Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
    </Modal>
  )
}

function BlacklistModal({ g, onClose, onSaved }: { g: Guest; onClose: () => void; onSaved: () => void }) {
  const run = useHotel((s) => s.run)
  const [reason, setReason] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Blacklist ${g.firstName} ${g.lastName}?`}
      description="Front desk will be warned, and only a manager can accept future bookings."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 10}
            onClick={async () => {
              const r = await run('guest.blacklist', { id: g.id, reason: reason.trim() })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success(`${g.firstName} ${g.lastName} blacklisted`)
              onSaved()
              onClose()
            }}
          >
            Blacklist guest
          </Button>
        </>
      }
    >
      <Field label="Reason" hint="Be factual. The guest can request to see this under the NDPA.">
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged room furniture, ₦80,000 unpaid (Room 204, 12 Sep)" />
      </Field>
    </Modal>
  )
}

function MergeModal({ g, bookings, dupes, onClose }: { g: Guest; bookings: number; dupes: Dup[]; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const router = useRouter()
  const other = dupes[0]!
  const score = (x: Guest) => x.stays + (x.vip ? 10 : 0)
  const [keep, setKeep] = useState(score(other) > score(g) ? other.id : g.id)
  const cards = [
    { x: g, n: bookings },
    { x: other as Guest, n: other.bookings },
  ]
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Merge duplicate profiles"
      description="Choose the profile to keep. Bookings, stays and preferences from the other are moved onto it, and the other profile is removed."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={async () => {
              const drop = keep === g.id ? other.id : g.id
              const r = await run<{ moved: number }>('guest.merge', { keepId: keep, dropId: drop })
              if (!r.ok) return toast.error('Not merged', r.error)
              toast.success('Profiles merged', `${plural(r.moved, 'booking')} moved. Logged in the audit trail.`)
              onClose()
              router.replace(`/staff/guests/${keep}`)
            }}
          >
            Merge into selected profile
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        {cards.map(({ x, n }) => (
          <button key={x.id} type="button" onClick={() => setKeep(x.id)} className={cn('rounded-xl border p-4 text-left', keep === x.id ? 'border-gold bg-gold-soft/60 ring-2 ring-gold/30' : 'border-line hover:bg-sunken')}>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-medium">
                {x.firstName} {x.lastName}
              </span>
              <Badge tone={keep === x.id ? 'gold' : 'neutral'}>{keep === x.id ? 'Keep this profile' : 'Merge away'}</Badge>
            </div>
            <dl className="text-[13px]">
              <KeyValue label="Email">{x.email}</KeyValue>
              <KeyValue label="Phone">{x.phone}</KeyValue>
              <KeyValue label="Company">{x.company || '—'}</KeyValue>
              <KeyValue label="VIP">{x.vip ? 'Yes' : 'No'}</KeyValue>
              <KeyValue label="Earlier stays">{x.stays}</KeyValue>
              <KeyValue label="Bookings here">{n}</KeyValue>
              <KeyValue label="Preferences">{x.preferences.join(', ') || '—'}</KeyValue>
            </dl>
          </button>
        ))}
      </div>
    </Modal>
  )
}

function EraseModal({ g, active, onClose, onSaved }: { g: Guest; active: boolean; onClose: () => void; onSaved: () => void }) {
  const run = useHotel((s) => s.run)
  const [confirm, setConfirm] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Erase personal data"
      description={`Right-to-erasure request for ${g.firstName} ${g.lastName}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            disabled={active || confirm.trim().toLowerCase() !== g.lastName.toLowerCase()}
            onClick={async () => {
              const r = await run('guest.erase', { id: g.id })
              if (!r.ok) return toast.error('Not erased', r.error)
              toast.success('Personal data erased', 'Invoices and payments are kept for tax records.')
              onSaved()
              onClose()
            }}
          >
            Erase permanently
          </Button>
        </>
      }
    >
      {active ? (
        <Callout tone="warn">This guest has an upcoming or current stay. Erase their data after they check out.</Callout>
      ) : (
        <div className="space-y-3 text-[13px]">
          <p className="text-ink-2">Removes name, phone, email, ID, preferences and notes. Invoices, payments and the audit trail are kept anonymously, as tax law requires.</p>
          <Field label={`Type "${g.lastName}" to confirm`}>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  )
}
