'use client'

import { Download, Lock, Search } from 'lucide-react'
import { useState } from 'react'
import { Avatar, Badge, Button, EmptyState, Input, Panel, PageHeader, Select, Table, Td, Th, type Tone } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { fmtDateTime } from '@/lib/dates'
import type { AuditEntry, Module } from '@/lib/types'
import { MODULES } from '@/lib/types'
import { useDebounced, useLookups, useQuery } from '@/lib/client/hooks'
import { query } from '@/lib/client/store'

const TONE: Record<Module, Tone> = { Reservations: 'info', 'Front desk': 'gold', Billing: 'gold', POS: 'warn', Housekeeping: 'ok', Maintenance: 'danger', Guests: 'info', Rates: 'gold', Inventory: 'neutral', Accounting: 'neutral', Events: 'info', HR: 'neutral', Channels: 'info', Services: 'ok', Settings: 'neutral', Security: 'danger', System: 'dark' }

export default function AuditPage() {
  const [q, setQ] = useState('')
  const [mod, setMod] = useState('')
  const [user, setUser] = useState('')
  const [limit, setLimit] = useState(150)
  const dq = useDebounced(q, 300)
  const { data, loading } = useQuery<{ entries: AuditEntry[]; total: number; actors: string[] }>({ type: 'audit', q: dq, module: mod, user, limit })
  const look = useLookups()
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Audit log"
        description="Every booking, payment, void, sign-in change and status change, with the person who made it and when."
        actions={
          <Button
            onClick={async () => {
              const r = await query<{ entries: AuditEntry[] }>({ type: 'audit', q: dq, module: mod, user, limit: 2000 })
              if (r.ok) downloadCsv('audit-log.csv', ['Time', 'User', 'Module', 'Action', 'Detail', 'Reference'], r.entries.map((e) => [e.at, look.actor(e.userId), e.module, e.action, e.detail, e.ref ?? '']))
            }}
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search actions, guests, references" className="pl-8" />
        </div>
        <Select value={mod} onChange={(e) => setMod(e.target.value)} className="w-44">
          <option value="">All modules</option>
          {MODULES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <Select value={user} onChange={(e) => setUser(e.target.value)} className="w-48">
          <option value="">All staff</option>
          {(data?.actors ?? []).map((a) => (
            <option key={a} value={a}>
              {look.actor(a)}
            </option>
          ))}
        </Select>
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-ink-3">
          <Lock className="size-3.5" /> {data?.total ?? 0} entries · entries can&apos;t be edited or deleted
        </span>
      </div>
      <Panel>
        {loading && !data ? (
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
        {data && data.total > data.entries.length && (
          <div className="border-t border-line p-3 text-center">
            <Button size="sm" onClick={() => setLimit(limit + 300)}>
              Load more
            </Button>
          </div>
        )}
      </Panel>
    </div>
  )
}
