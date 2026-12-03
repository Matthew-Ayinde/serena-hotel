'use client'

import { Ban, BriefcaseIcon, Building2, ClipboardListIcon, ContactIcon, CopyIcon, CrownIcon, Download, HandPlatterIcon, MailIcon, Plus, Search, SparklesIcon, Star, StarIcon, Users, UtensilsCrossedIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, EmptyState, Field, Input, Panel, PageHeader, Pills, Select, Stat, StatGrid, Table, Tabs, Td, Th } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { fmtDate } from '@/lib/dates'
import { naira, nairaCompact } from '@/lib/format'
import type { Company, Guest, Payment, Survey } from '@/lib/types'
import { useDebounced, useQuery } from '@/lib/client/hooks'
import { query, useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { VipMark } from '../status'

type Row = Guest & { duplicate: boolean; inHouse: boolean; upcoming?: string; lastStay?: string; totalStays: number }
type Counts = { all: number; vip: number; corporate: number; marketing: number; blacklisted: number; inhouse: number; duplicates: number }

export default function Guests() {
  const [tab, setTab] = useState<'profiles' | 'companies' | 'feedback'>('profiles')
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Guests" description="Every guest profile with stay history, spend and preferences. One record per person, shared by every desk." />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'profiles', label: 'Profiles' }, { value: 'companies', label: 'Companies & agents' }, { value: 'feedback', label: 'Feedback' }]} />
      <div className="mt-5">{tab === 'profiles' ? <Profiles /> : tab === 'companies' ? <Companies /> : <Feedback />}</div>
    </div>
  )
}

function Profiles() {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(0)
  const dq = useDebounced(q, 300)
  const { data, loading } = useQuery<{ guests: Row[]; total: number; counts: Counts }>({ type: 'guests', q: dq, filter, page, limit: 50 })
  const c = data?.counts
  return (
    <>
      <StatGrid className="grid-cols-2 md:grid-cols-5">
        <Stat icon={ContactIcon} label="Profiles" value={c?.all ?? '—'} />
        <Stat icon={CrownIcon} label="VIP guests" value={c?.vip ?? '—'} />
        <Stat icon={BriefcaseIcon} label="Corporate guests" value={c?.corporate ?? '—'} />
        <Stat icon={MailIcon} label="Marketing opt-ins" value={c?.marketing ?? '—'} />
        <Stat icon={CopyIcon} label="Possible duplicates" value={c?.duplicates ?? '—'} tone={c?.duplicates ? 'warn' : undefined} className="col-span-2 md:col-span-1" />
      </StatGrid>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} placeholder="Name, email, phone or company" className="pl-8" />
        </div>
        <Pills
          value={filter}
          onChange={(v) => { setFilter(v); setPage(0) }}
          items={[
            { value: 'all', label: 'All guests', count: c?.all },
            { value: 'vip', label: 'VIP', count: c?.vip },
            { value: 'corporate', label: 'Corporate', count: c?.corporate },
            { value: 'inhouse', label: 'In house', count: c?.inhouse },
            { value: 'duplicates', label: 'Possible duplicates', count: c?.duplicates },
            { value: 'blacklisted', label: 'Blacklisted', count: c?.blacklisted },
          ]}
        />
        <Button
          className="ml-auto"
          onClick={async () => {
            const r = await query<{ guests: Guest[] }>({ type: 'guestExport' })
            if (!r.ok) return toast.error('Export failed', r.error)
            downloadCsv('guest-list.csv', ['First name', 'Last name', 'Email', 'Phone', 'Nationality', 'Company', 'VIP', 'Stays', 'Spend on record', 'Loyalty points', 'Marketing consent'], r.guests.map((g) => [g.firstName, g.lastName, g.email, g.phone, g.nationality, g.company ?? '', g.vip ? 'Yes' : 'No', g.stays, g.spend ?? 0, g.loyaltyPoints ?? 0, g.marketing ? 'Yes' : 'No']))
            toast.success('Guest list exported', 'CSV with marketing consent per guest.')
          }}
        >
          <Download className="size-4" /> Export
        </Button>
      </div>
      <Panel className="mt-4">
        {loading && !data ? (
          <div className="h-60 animate-pulse-soft" />
        ) : data?.guests.length ? (
          <Table minWidth={900}>
            <thead>
              <tr>
                <Th>Guest</Th>
                <Th>Contact</Th>
                <Th>Nationality</Th>
                <Th align="right">Stays</Th>
                <Th>Last stay</Th>
                <Th align="right">Spend on record</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {data.guests.map((g) => (
                <tr key={g.id} className="hover:bg-sunken/60">
                  <Td>
                    <Link href={`/staff/guests/${g.id}`} className="block">
                      <span className="flex flex-wrap items-center gap-1.5 font-medium hover:underline">
                        {g.firstName} {g.lastName} {g.vip && <VipMark />}
                        {g.blacklist && (
                          <span title={g.blacklist.reason} className="inline-flex items-center gap-1 rounded bg-danger-soft px-1 text-[10.5px] font-semibold text-danger">
                            <Ban className="size-2.5" />
                            BLACKLIST
                          </span>
                        )}
                        {g.duplicate && <Badge tone="warn">Duplicate?</Badge>}
                      </span>
                      {g.company && <span className="text-xs text-ink-3">{g.company}</span>}
                    </Link>
                  </Td>
                  <Td>
                    <div className="text-[13px]">{g.phone}</div>
                    <div className="max-w-56 truncate text-xs text-ink-3">{g.email}</div>
                  </Td>
                  <Td>{g.nationality}</Td>
                  <Td align="right">{g.totalStays}</Td>
                  <Td>{g.lastStay ? fmtDate(g.lastStay, 'd MMM yyyy') : '—'}</Td>
                  <Td align="right">
                    <span title={naira(g.spend ?? 0)}>{g.spend ? nairaCompact(g.spend) : '—'}</span>
                  </Td>
                  <Td>{g.inHouse ? <Badge tone="gold">In house</Badge> : g.upcoming ? <span className="text-xs text-ink-2">Arrives {fmtDate(g.upcoming)}</span> : <span className="text-ink-3">—</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No guests match" body="Try another name, or clear the filter." />
        )}
        {data && data.total > 50 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-3">
            <span>
              {page * 50 + 1}–{Math.min(data.total, (page + 1) * 50)} of {data.total}
            </span>
            <span className="flex gap-2">
              <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" disabled={(page + 1) * 50 >= data.total} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </span>
          </div>
        )}
      </Panel>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
        <Users className="size-3.5" /> Stays include history imported from the old records. Spend covers stays completed in this system.
      </p>
    </>
  )
}

function Companies() {
  const companies = useHotel((s) => s.companies)
  const payments = useHotel((s) => s.payments)
  const run = useHotel((s) => s.run)
  const [edit, setEdit] = useState<Partial<Company> | null>(null)
  const ledger = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of payments as Payment[]) if (p.method === 'City ledger' && p.company) m.set(p.company, (m.get(p.company) ?? 0) + p.amount)
    return m
  }, [payments])
  return (
    <Panel icon={BriefcaseIcon} title="Corporate and agent accounts" subtitle="Negotiated rates, credit limits and the city ledger" actions={<Button size="sm" variant="primary" onClick={() => setEdit({ kind: 'Corporate', creditLimit: 1_000_000, discount: 10 })}><Plus className="size-3.5" />New account</Button>}>
      <Table minWidth={760}>
        <thead>
          <tr>
            <Th>Account</Th>
            <Th>Contact</Th>
            <Th align="right">Discount</Th>
            <Th align="right">Credit limit</Th>
            <Th align="right">On city ledger</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {companies.map((c) => {
            const owed = ledger.get(c.name) ?? 0
            return (
              <tr key={c.id}>
                <Td>
                  <div className="flex items-center gap-2 font-medium">
                    <Building2 className="size-3.5 text-ink-3" /> {c.name}
                  </div>
                  <div className="text-xs text-ink-3">{c.kind}{c.commission ? ` · ${c.commission}% commission` : ''}</div>
                </Td>
                <Td>
                  <div>{c.contact}</div>
                  <div className="text-xs text-ink-3">{c.email}</div>
                </Td>
                <Td align="right">{c.discount}%</Td>
                <Td align="right">{naira(c.creditLimit)}</Td>
                <Td align="right" className={owed > c.creditLimit ? 'text-danger' : ''}>
                  {naira(owed)}
                </Td>
                <Td className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => setEdit(c)}>
                    Edit
                  </Button>
                </Td>
              </tr>
            )
          })}
        </tbody>
      </Table>
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit.id ? `Edit ${edit.name}` : 'New account'}
          footer={
            <>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!edit.name}
                onClick={async () => {
                  const { id, ...data } = edit
                  const r = await run('entity.save', { entity: 'company', id, data: { name: data.name, contact: data.contact ?? '', email: data.email ?? '', phone: data.phone ?? '', address: data.address, creditLimit: Number(data.creditLimit) || 0, discount: Number(data.discount) || 0, kind: data.kind ?? 'Corporate', commission: data.commission ? Number(data.commission) : undefined } })
                  if (!r.ok) return toast.error('Not saved', r.error)
                  toast.success('Account saved')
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
            <Field label="Type">
              <Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as Company['kind'] })}>
                <option>Corporate</option>
                <option>Agent</option>
              </Select>
            </Field>
            <Field label="Contact person">
              <Input value={edit.contact ?? ''} onChange={(e) => setEdit({ ...edit, contact: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input value={edit.email ?? ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </Field>
            <Field label="Address">
              <Input value={edit.address ?? ''} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
            </Field>
            <Field label="Discount on room rate (%)">
              <Input inputMode="numeric" value={edit.discount ?? ''} onChange={(e) => setEdit({ ...edit, discount: Number(e.target.value.replace(/\D/g, '')) })} />
            </Field>
            <Field label="Credit limit (₦)">
              <Input inputMode="numeric" value={edit.creditLimit ?? ''} onChange={(e) => setEdit({ ...edit, creditLimit: Number(e.target.value.replace(/\D/g, '')) })} />
            </Field>
            {edit.kind === 'Agent' && (
              <Field label="Commission (%)">
                <Input inputMode="numeric" value={edit.commission ?? ''} onChange={(e) => setEdit({ ...edit, commission: Number(e.target.value.replace(/\D/g, '')) })} />
              </Field>
            )}
          </div>
        </Modal>
      )}
    </Panel>
  )
}

function Feedback() {
  const { data } = useQuery<{ surveys: Survey[] }>({ type: 'misc' })
  const s = data?.surveys ?? []
  const avg = (k: keyof Survey) => (s.length ? (s.reduce((a, x) => a + Number(x[k]), 0) / s.length).toFixed(1) : '—')
  return (
    <>
      <StatGrid className="grid-cols-2 md:grid-cols-5">
        <Stat icon={ClipboardListIcon} label="Surveys" value={s.length} />
        <Stat icon={StarIcon} label="Overall" value={avg('overall')} sub="out of 5" tone="gold" />
        <Stat icon={SparklesIcon} label="Cleanliness" value={avg('cleanliness')} />
        <Stat icon={HandPlatterIcon} label="Service" value={avg('service')} />
        <Stat icon={UtensilsCrossedIcon} label="Food" value={avg('food')} className="col-span-2 md:col-span-1" />
      </StatGrid>
      <Panel icon={StarIcon} className="mt-4" title="Post-stay surveys" subtitle="Sent automatically at check-out. Scores of 3 or less open a complaint for follow-up.">
        <ul className="divide-y divide-line">
          {s.map((x) => (
            <li key={x.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-medium">{x.guestName}</span>
                <span className="inline-flex items-center gap-1 text-xs text-ink-3">
                  <Star className="size-3.5 fill-gold text-gold" /> {x.overall}/5 · {fmtDate(x.at.slice(0, 10), 'd MMM yyyy')}
                </span>
              </div>
              {x.comment && <p className="mt-1 text-[13px] text-ink-2">“{x.comment}”</p>}
            </li>
          ))}
          {!s.length && <li className="px-4 py-8 text-center text-[13px] text-ink-3">No surveys yet.</li>}
        </ul>
      </Panel>
    </>
  )
}
