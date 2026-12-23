'use client'

import { ChevronLeft, ChevronRight, Download, Lock, Search } from 'lucide-react'
import { useState } from 'react'
import { Avatar, Badge, Button, EmptyState, Field, Input, Panel, PageHeader, Select, Table, Td, Th, type Tone } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { fmtDateTime } from '@/lib/dates'
import type { AuditEntry, Module } from '@/lib/types'
import { MODULES } from '@/lib/types'
import { useDebounced, useLookups, useQuery } from '@/lib/client/hooks'
import { toast } from '@/lib/client/toast'
import { query } from '@/lib/client/store'

const TONE: Record<Module, Tone> = { Reservations: 'info', 'Front desk': 'gold', Billing: 'gold', POS: 'warn', Housekeeping: 'ok', Maintenance: 'danger', Guests: 'info', Rates: 'gold', Inventory: 'neutral', Accounting: 'neutral', Events: 'info', HR: 'neutral', Channels: 'info', Services: 'ok', Settings: 'neutral', Security: 'danger', System: 'dark' }

const initial = { q: '', module: '', user: '', from: '', to: '' }
type Results = { entries: AuditEntry[]; total: number; actors: string[] }

export default function Audit() {
  const [filters, setFilters] = useState(initial)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [exporting, setExporting] = useState(false)
  const update = (patch: Partial<typeof initial>) => {
    setFilters({ ...filters, ...patch })
    setPage(1)
  }
  const q = useDebounced(filters.q.trim(), 300)
  const invalid = filters.from && filters.to && filters.from > filters.to
  const params = { type: 'audit', ...filters, q }
  const { data, loading, error } = useQuery<Results>(invalid ? null : { ...params, page, limit })
  const busy = loading || q !== filters.q.trim()
  const total = data?.total ?? 0
  const pages = Math.ceil(total / limit)
  const offset = (page - 1) * limit
  const first = Math.max(1, Math.min(page - 2, pages - 4))
  const look = useLookups()

  async function exportCsv() {
    setExporting(true)
    try {
      const entries: AuditEntry[] = []
      for (let batch = 1; ; batch++) {
        const result = await query<Results>({ ...params, limit: 2000, page: batch })
        if (!result.ok) return toast.error('Export failed', result.error)
        entries.push(...result.entries)
        if (batch * 2000 >= result.total) break
      }
      downloadCsv('audit-log.csv', ['Time', 'User', 'Module', 'Action', 'Detail', 'Reference'],
        entries.map((e) => [e.at, look.actor(e.userId), e.module, e.action, e.detail, e.ref ?? '']))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Audit log"
        description="Every booking, payment, void, sign-in change and status change, with the person who made it and when."
        actions={
          <Button onClick={exportCsv} loading={exporting} disabled={busy || !!invalid || !!error || !total}>
            <Download className="size-4" /> Export
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Search audit log" className="min-w-0 basis-full sm:flex-1 sm:min-w-80">
          <span className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
            <Input type="search" value={filters.q} onChange={(e) => update({ q: e.target.value })}
              placeholder="Action, guest, staff, room or reference" className="pl-8" />
          </span>
        </Field>
        <Field label="Module" className="w-40">
          <Select value={filters.module} onChange={(e) => update({ module: e.target.value })}>
            <option value="">All modules</option>
            {MODULES.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Staff member" className="w-48">
          <Select value={filters.user} onChange={(e) => update({ user: e.target.value })}>
            <option value="">All staff</option>
            {(data?.actors ?? []).slice().sort((a, b) => look.actor(a).localeCompare(look.actor(b))).map((a) => (
              <option key={a} value={a}>{look.actor(a)}</option>
            ))}
          </Select>
        </Field>
        <Field label="From">
          <Input type="date" allowEmpty value={filters.from} max={filters.to || undefined} onChange={(e) => update({ from: e.target.value })} />
        </Field>
        <Field label="To">
          <Input type="date" allowEmpty value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} />
        </Field>
        <Button variant="ghost" disabled={!Object.values(filters).some(Boolean)} onClick={() => update(initial)}>Clear filters</Button>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
        <span role="status">
          {invalid ? 'Choose an end date on or after the start date.' : busy ? 'Searching…' : error ||
            (total ? `${offset + 1}–${Math.min(offset + limit, total)} of ${total} entries` : '0 entries')}
        </span>
        <span className="inline-flex items-center gap-1.5 text-ink-3">
          <Lock className="size-3.5" /> Entries can&apos;t be edited or deleted
        </span>
      </div>
      <Panel>
        {!invalid && !error && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 text-xs text-ink-2">
            <label className="flex items-center gap-2">
              Rows per page
              <Select className="w-20" value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1) }}>
                {[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}
              </Select>
            </label>
            <nav aria-label="Audit pages" className="flex items-center gap-1">
              <span className="mr-2">Page {page} of {pages}</span>
              <Button size="sm" aria-label="Previous page" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="size-4" />
              </Button>
              {Array.from({ length: Math.min(5, pages) }, (_, i) => first + i).map((n) => (
                <Button key={n} size="sm" className="hidden sm:inline-flex" variant={n === page ? 'primary' : 'ghost'}
                  aria-current={n === page ? 'page' : undefined} disabled={busy} onClick={() => setPage(n)}>{n}</Button>
              ))}
              <Button size="sm" aria-label="Next page" disabled={busy || page >= pages} onClick={() => setPage(page + 1)}>
                <ChevronRight className="size-4" />
              </Button>
            </nav>
          </div>
        )}
        {invalid || error ? (
          <EmptyState title={invalid ? 'Invalid date range' : 'Unable to load entries'} />
        ) : busy ? (
          <div className="h-60 animate-pulse-soft" />
        ) : data?.entries.length ? (
          <Table minWidth={1000}>
            <thead>
              <tr>
                <Th>Time</Th>
                <Th>Staff</Th>
                <Th>Module</Th>
                <Th>Action</Th>
                <Th>Detail</Th>
                <Th>Ref</Th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => {
                const s = look.staffMember(e.userId)
                return (
                  <tr key={e.id}>
                    <Td className="num text-xs whitespace-nowrap text-ink-2">{fmtDateTime(e.at)}</Td>
                    <Td>
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <Avatar initials={s?.initials ?? 'SY'} size="sm" tone={s ? 'dark' : 'neutral'} />
                        {look.actor(e.userId)}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={TONE[e.module] ?? 'neutral'}>{e.module}</Badge>
                    </Td>
                    <Td className="font-medium whitespace-nowrap">{e.action}</Td>
                    <Td className="min-w-80 text-ink-2">{e.detail}</Td>
                    <Td className="text-xs whitespace-nowrap text-ink-3">{e.ref}</Td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState title="No entries match these filters" />
        )}
      </Panel>
    </div>
  )
}
