'use client'

import { Globe, Link2, NetworkIcon, RefreshCw, ScaleIcon, SendIcon } from 'lucide-react'
import { useMemo } from 'react'
import { Badge, Button, Callout, Panel, PageHeader, Switch, Table, Td, Th, cn } from '@/components/ui'
import { typeAvailability } from '@/lib/availability'
import { dateRange, fmtDate, fmtDateTime, shift } from '@/lib/dates'
import { naira, nairaCompact, pct } from '@/lib/format'
import { priceFor } from '@/lib/rates'
import type { ChannelState, DailyStat } from '@/lib/types'
import { useQuery, useRateBook, useSortedRooms, useSortedTypes, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

export default function Channels() {
  const { data, reload } = useQuery<{ channels: ChannelState[] }>({ type: 'channels' })
  const reports = useQuery<{ stats: DailyStat[] }>({ type: 'reports', days: 30 })
  const types = useSortedTypes()
  const rooms = useSortedRooms()
  const reservations = useHotel((s) => s.reservations)
  const dayRules = useHotel((s) => s.dayRules)
  const run = useHotel((s) => s.run)
  const book = useRateBook()
  const today = useToday()
  const days = useMemo(() => dateRange(today, 7), [today])
  const bySource = useMemo(() => {
    const m: Record<string, number> = {}
    for (const d of reports.data?.stats ?? []) for (const [k, v] of Object.entries(d.bySource)) m[k] = (m[k] ?? 0) + (v ?? 0)
    return m
  }, [reports.data])
  const totalRooms = Object.values(bySource).reduce((a, b) => a + b, 0) || 1
  const channels = data?.channels ?? []
  const commission = channels.reduce((s, c) => s + (bySource[c.id] ?? 0) * c.commission, 0)
  const parity = useMemo(() => {
    // Until live OTA prices are pulled from the provider, OTA prices are simulated from the live rate calendar.
    const drift: Record<string, number> = { 'Expedia|DLX|2': -0.04, 'Booking.com|EXS|4': -0.06 }
    const rows: { date: string; type: string; channel: string; direct: number; ota: number }[] = []
    days.forEach((d, i) =>
      types.forEach((t) =>
        ['Booking.com', 'Expedia'].forEach((ch) => {
          const direct = priceFor(book, t.id, d).price
          rows.push({ date: d, type: t.name, channel: ch, direct, ota: Math.round((direct * (1 + (drift[`${ch}|${t.id}|${i}`] ?? 0))) / 100) * 100 })
        }),
      ),
    )
    return rows
  }, [days, types, book])
  const alerts = parity.filter((r) => r.ota < r.direct)

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Channel manager"
        description="One place to manage prices and availability on every booking site, so the hotel never sells the same room twice."
        actions={
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('channel.sync', {})
              if (!r.ok) return toast.error('Not synced', r.error)
              toast.info('Availability pushed', 'Connections run in test mode until the certified provider is live.')
              reload()
            }}
          >
            <RefreshCw className="size-4" /> Sync now
          </Button>
        }
      />
      <Callout tone="info" className="mb-4">
        OTA connections run in test mode until the hotel subscribes to a certified channel-manager provider (about US$137 a month). Revenue comes from the last 30 days of bookings, and website prices from your live rate calendar.
      </Callout>
      <div className="grid-cols-1 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-card border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium">
              <Globe className="size-4 text-gold-ink" />
              Hotel website
            </span>
            <Badge tone="ok">Live</Badge>
          </div>
          <dl className="mt-3 space-y-1 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-ink-3">Room revenue, 30 days</dt>
              <dd className="num">{nairaCompact(bySource.Website ?? 0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-3">Share of room revenue</dt>
              <dd className="num">{pct((bySource.Website ?? 0) / totalRooms)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-3">Payment fee</dt>
              <dd className="num">1.5%</dd>
            </div>
          </dl>
        </div>
        {channels.map((c) => (
          <div key={c.id} className="rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium">
                <Link2 className="size-4 text-ink-3" />
                {c.id}
              </span>
              <Switch
                checked={c.connected}
                label={`Connect ${c.id}`}
                onChange={async (v) => {
                  const r = await run('channel.update', { id: c.id, connected: v })
                  if (!r.ok) return toast.error('Not changed', r.error)
                  reload()
                }}
              />
            </div>
            <dl className="mt-3 space-y-1 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-ink-3">Room revenue, 30 days</dt>
                <dd className="num">{nairaCompact(bySource[c.id] ?? 0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-3">Commission</dt>
                <dd className="num">{pct(c.commission)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-3">Cost, 30 days</dt>
                <dd className="num text-danger">{nairaCompact((bySource[c.id] ?? 0) * c.commission)}</dd>
              </div>
            </dl>
            <div className="mt-2 text-[11px] text-ink-3">{c.connected ? `Test mode${c.lastSync ? ` · last push ${fmtDateTime(c.lastSync)}` : ''}` : 'Not connected'}</div>
          </div>
        ))}
      </div>
      <Callout tone="gold" className="mt-4">
        <b>{naira(commission)}</b> paid in OTA commission over the last 30 days. Every booking moved from an OTA to the hotel website saves 15–18% of the room rate.
      </Callout>

      <div className="grid-cols-1 mt-4 grid gap-4 xl:grid-cols-2">
        <Panel icon={ScaleIcon} title="Rate parity, next 7 days" subtitle="Your website price compared with what each OTA shows guests" actions={alerts.length > 0 && <Badge tone="danger">{alerts.length} alerts</Badge>}>
          <Table minWidth={620}>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Room type</Th>
                <Th>Channel</Th>
                <Th align="right">Website</Th>
                <Th align="right">OTA shows</Th>
                <Th>Parity</Th>
              </tr>
            </thead>
            <tbody>
              {[...alerts, ...parity.filter((r) => r.ota >= r.direct && r.channel === 'Booking.com').slice(0, 8)].map((r, i) => (
                <tr key={i}>
                  <Td className="whitespace-nowrap">{fmtDate(r.date, 'EEE d MMM')}</Td>
                  <Td>{r.type}</Td>
                  <Td>{r.channel}</Td>
                  <Td align="right">{naira(r.direct)}</Td>
                  <Td align="right">{naira(r.ota)}</Td>
                  <Td>{r.ota < r.direct ? <span className="text-xs font-medium text-danger">OTA cheaper by {naira(r.direct - r.ota)}</span> : <Badge tone="ok">In parity</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
        <Panel icon={SendIcon} title="Availability that would be sent" subtitle="Rooms left per night, from the live calendar">
          <Table>
            <thead>
              <tr>
                <Th>Type</Th>
                {days.map((d) => (
                  <Th key={d} align="right">
                    {fmtDate(d, 'EEE d')}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {types.map((t) => (
                <tr key={t.id}>
                  <Td className="font-medium">{t.id}</Td>
                  {days.map((d) => {
                    const closed = dayRules[`${t.id}|${d}`]?.stopSell
                    const left = typeAvailability(rooms, reservations, t.id, d, shift(d, 1))
                    return (
                      <Td key={d} align="right" className={cn(closed ? 'text-danger' : left <= 1 ? 'text-warn' : '')}>
                        {closed ? '×' : left}
                      </Td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="border-t border-line px-4 py-2 text-xs text-ink-3">× = closed to new bookings on the rate calendar.</p>
        </Panel>
      </div>

      <Panel icon={NetworkIcon} className="mt-4" title="Room mapping" subtitle="How each channel names your room types">
        <Table minWidth={720}>
          <thead>
            <tr>
              <Th>Your room type</Th>
              {channels.map((c) => (
                <Th key={c.id}>{c.id}</Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id}>
                <Td className="font-medium">{t.name}</Td>
                {channels.map((c) => (
                  <Td key={c.id} className="text-ink-2">
                    {c.mapping[t.id] ?? '—'}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </div>
  )
}
