'use client'

import { AwardIcon, BanknoteIcon, BedDoubleIcon, Building2Icon, CalendarRangeIcon, ChartPieIcon, Download, FileTextIcon, GlobeIcon, LayersIcon, Printer, SprayCanIcon, TagIcon, TrendingUpIcon } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import { Button, Panel, PageHeader, Segmented, Skeleton, Stat, StatGrid, Table, Td, Th } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { fmtDate } from '@/lib/dates'
import { naira, nairaCompact, pct } from '@/lib/format'
import type { DailyStat } from '@/lib/types'
import { useHotelProfile, useLookups, useQuery } from '@/lib/client/hooks'
import { toast } from '@/lib/client/toast'

const TrendChart = dynamic(() => import('@/components/staff/charts').then((m) => m.TrendChart), { ssr: false, loading: () => <Skeleton className="h-[210px]" /> })
const RankedBars = dynamic(() => import('@/components/staff/charts').then((m) => m.RankedBars), { ssr: false, loading: () => <Skeleton className="h-32" /> })

import { outletLabel, type Outlet } from '@/lib/types'

type Data = { outletSales: { _id: Outlet; checks: number; net: number }[]; stats: DailyStat[]; forecast: { date: string; rooms: number; revenue: number; occupancy: number }[]; los: number; departures: number; topItems: { _id: string; qty: number; revenue: number }[]; housekeeping: { _id: string; done: number }[] }

export default function Reports() {
  const [days, setDays] = useState('30')
  const { data, loading } = useQuery<Data>({ type: 'reports', days })
  const hotel = useHotelProfile()
  const look = useLookups()
  const stats = useMemo(() => data?.stats ?? [], [data])
  const k = useMemo(() => {
    const sold = stats.reduce((s, d) => s + d.roomsSold, 0)
    const avail = stats.reduce((s, d) => s + d.roomsAvailable, 0)
    const room = stats.reduce((s, d) => s + d.roomRevenue, 0)
    const fnb = stats.reduce((s, d) => s + d.fnbRevenue, 0)
    const other = stats.reduce((s, d) => s + d.otherRevenue, 0)
    const bySource = new Map<string, number>()
    const byPlan = new Map<string, number>()
    for (const d of stats) {
      for (const [src, v] of Object.entries(d.bySource)) bySource.set(src, (bySource.get(src) ?? 0) + (v ?? 0))
      for (const [p, v] of Object.entries(d.byPlan ?? {})) byPlan.set(p, (byPlan.get(p) ?? 0) + v)
    }
    return { sold, avail, room, fnb, other, total: room + fnb + other, occ: avail ? sold / avail : 0, adr: sold ? room / sold : 0, revpar: avail ? room / avail : 0, bySource, byPlan, noShows: stats.reduce((s, d) => s + (d.noShows ?? 0), 0) }
  }, [stats])
  const first = stats[0]?.date
  const last = stats.at(-1)?.date

  return (
    <div className="print-area mx-auto max-w-[1400px]">
      <PageHeader
        title="Reports"
        description={first && last ? `${fmtDate(first, 'd MMM')} – ${fmtDate(last, 'd MMM yyyy')} · closed days up to last night's audit · ${hotel.name}` : 'Loading…'}
        actions={
          <>
            <Segmented value={days} onChange={setDays} items={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '12 months' }]} />
            <Button className="no-print" onClick={() => window.print()}>
              <Printer className="size-4" /> PDF
            </Button>
            <Button
              variant="primary"
              className="no-print"
              disabled={!stats.length}
              onClick={() => {
                downloadCsv(
                  `${hotel.codePrefix.toLowerCase()}-daily-revenue-${first}-to-${last}.csv`,
                  ['Date', 'Rooms available', 'Rooms sold', 'Occupancy %', 'ADR', 'RevPAR', 'Room revenue', 'F&B revenue', 'Other revenue', 'Total revenue', 'No-shows'],
                  stats.map((d) => [d.date, d.roomsAvailable, d.roomsSold, d.roomsAvailable ? ((d.roomsSold / d.roomsAvailable) * 100).toFixed(1) : 0, d.roomsSold ? Math.round(d.roomRevenue / d.roomsSold) : 0, d.roomsAvailable ? Math.round(d.roomRevenue / d.roomsAvailable) : 0, d.roomRevenue, d.fnbRevenue, d.otherRevenue, d.roomRevenue + d.fnbRevenue + d.otherRevenue, d.noShows ?? 0]),
                )
                toast.success('Report exported', 'Daily revenue CSV downloaded. It opens in Excel or Google Sheets.')
              }}
            >
              <Download className="size-4" /> Export CSV
            </Button>
          </>
        }
      />

      <StatGrid className="grid-cols-2 lg:grid-cols-6">
        <Stat icon={Building2Icon} label="Occupancy" value={pct(k.occ, 1)} sub={`${k.sold.toLocaleString('en-NG')} room nights sold`} />
        <Stat icon={TagIcon} label="ADR" value={nairaCompact(k.adr)} sub="Average daily rate" />
        <Stat icon={TrendingUpIcon} label="RevPAR" value={nairaCompact(k.revpar)} sub="Revenue per available room" />
        <Stat icon={CalendarRangeIcon} label="Avg length of stay" value={`${(data?.los ?? 0).toFixed(1)} n`} sub={`${data?.departures ?? 0} departures`} />
        <Stat icon={BedDoubleIcon} label="Room revenue" value={nairaCompact(k.room)} sub={`${k.total ? Math.round((k.room / k.total) * 100) : 0}% of total`} />
        <Stat icon={BanknoteIcon} label="Total revenue" value={nairaCompact(k.total)} sub="Net of VAT and service charge" />
      </StatGrid>

      <Panel className="mt-4" title="Sales by outlet" subtitle="Settled and room-posted checks, net of discounts before tax and service">
        <Table>
          <tbody>
            {(['Restaurant', 'Bar', 'Inside bar', 'Room service'] as const).map(outlet => {
              const sales = data?.outletSales?.find(row => row._id === outlet)
              return <tr key={outlet}>
                <Td>{outletLabel(outlet)}</Td>
                <Td align="right">{sales?.checks ?? 0} checks</Td>
                <Td align="right">{naira(sales?.net ?? 0)}</Td>
              </tr>
            })}
          </tbody>
        </Table>
      </Panel>
      <div className="grid-cols-1 mt-4 grid gap-4 lg:grid-cols-2">
        <Panel icon={Building2Icon} title="Occupancy" subtitle="Rooms sold ÷ rooms available, per night" bodyClassName="p-4">
          {loading ? <Skeleton className="h-[210px]" /> : <TrendChart label="Occupancy" data={stats.map((d) => ({ date: d.date, value: d.roomsAvailable ? d.roomsSold / d.roomsAvailable : 0 }))} format={(v) => pct(v)} domain={[0, 1]} />}
        </Panel>
        <Panel icon={TagIcon} title="Average daily rate" subtitle="Room revenue ÷ rooms sold, per night" bodyClassName="p-4">
          {loading ? <Skeleton className="h-[210px]" /> : <TrendChart label="ADR" color="var(--series-2)" data={stats.map((d) => ({ date: d.date, value: d.roomsSold ? d.roomRevenue / d.roomsSold : 0 }))} format={nairaCompact} />}
        </Panel>
        <Panel icon={ChartPieIcon} title="Revenue by department" subtitle="Net revenue for the period" bodyClassName="p-4">
          <RankedBars data={[{ label: 'Rooms', value: k.room }, { label: 'Food & beverage', value: k.fnb }, { label: 'Other', value: k.other }]} />
        </Panel>
        <Panel icon={GlobeIcon} title="Room revenue by booking source" subtitle="Direct channels avoid 15–18% OTA commission" bodyClassName="p-4">
          <RankedBars color="var(--series-2)" data={[...k.bySource.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)} />
        </Panel>
        <Panel icon={LayersIcon} title="Room revenue by rate plan" bodyClassName="p-4">
          <RankedBars color="var(--series-3)" data={[...k.byPlan.entries()].map(([label, value]) => ({ label: look.plan(label), value })).sort((a, b) => b.value - a.value)} />
        </Panel>
        <Panel icon={TrendingUpIcon} title="Forecast · next 30 nights" subtitle="Rooms already on the books (pace)" bodyClassName="p-4">
          {loading ? <Skeleton className="h-[210px]" /> : <TrendChart label="On the books" color="var(--series-4)" data={(data?.forecast ?? []).map((f) => ({ date: f.date, value: f.occupancy }))} format={(v) => pct(v)} domain={[0, 1]} />}
        </Panel>
        <Panel icon={AwardIcon} title="Best-selling items" subtitle="Restaurant and bar, by revenue">
          <Table>
            <tbody>
              {(data?.topItems ?? []).map((t) => (
                <tr key={t._id}>
                  <Td>{t._id}</Td>
                  <Td align="right">{t.qty}</Td>
                  <Td align="right">{naira(t.revenue)}</Td>
                </tr>
              ))}
              {!data?.topItems.length && (
                <tr>
                  <Td colSpan={3} className="text-center text-ink-3">
                    No till sales in this period yet.
                  </Td>
                </tr>
              )}
            </tbody>
          </Table>
        </Panel>
        <Panel icon={SprayCanIcon} title="Housekeeping productivity" subtitle="Cleaning and inspection tasks by assigned staff member">
          <Table>
            <tbody>
              {(data?.housekeeping ?? []).sort((a, b) => b.done - a.done).map((h) => (
                <tr key={h._id}>
                  <Td>{look.actor(h._id)}</Td>
                  <Td align="right">{h.done}</Td>
                </tr>
              ))}
              {!data?.housekeeping.length && (
                <tr>
                  <Td colSpan={2} className="text-center text-ink-3">
                    No completed tasks in this period yet.
                  </Td>
                </tr>
              )}
            </tbody>
          </Table>
        </Panel>
      </div>

      <Panel icon={FileTextIcon} className="mt-4" title="Daily revenue report" subtitle="The same figures as the CSV export">
        <Table minWidth={960}>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th align="right">Sold</Th>
              <Th align="right">Occ.</Th>
              <Th align="right">ADR</Th>
              <Th align="right">RevPAR</Th>
              <Th align="right">Rooms</Th>
              <Th align="right">F&amp;B</Th>
              <Th align="right">Other</Th>
              <Th align="right">Total</Th>
            </tr>
          </thead>
          <tbody>
            {[...stats].reverse().map((d) => (
              <tr key={d.date}>
                <Td className="whitespace-nowrap">{fmtDate(d.date, 'EEE d MMM')}</Td>
                <Td align="right">{d.roomsSold}</Td>
                <Td align="right">{d.roomsAvailable ? pct(d.roomsSold / d.roomsAvailable) : '—'}</Td>
                <Td align="right">{naira(d.roomsSold ? d.roomRevenue / d.roomsSold : 0)}</Td>
                <Td align="right">{naira(d.roomsAvailable ? d.roomRevenue / d.roomsAvailable : 0)}</Td>
                <Td align="right">{naira(d.roomRevenue)}</Td>
                <Td align="right">{naira(d.fnbRevenue)}</Td>
                <Td align="right">{naira(d.otherRevenue)}</Td>
                <Td align="right" className="font-medium">
                  {naira(d.roomRevenue + d.fnbRevenue + d.otherRevenue)}
                </Td>
              </tr>
            ))}
            <tr className="bg-sunken font-semibold">
              <Td>Total</Td>
              <Td align="right">{k.sold.toLocaleString('en-NG')}</Td>
              <Td align="right">{pct(k.occ)}</Td>
              <Td align="right">{naira(k.adr)}</Td>
              <Td align="right">{naira(k.revpar)}</Td>
              <Td align="right">{naira(k.room)}</Td>
              <Td align="right">{naira(k.fnb)}</Td>
              <Td align="right">{naira(k.other)}</Td>
              <Td align="right">{naira(k.total)}</Td>
            </tr>
          </tbody>
        </Table>
      </Panel>
    </div>
  )
}
