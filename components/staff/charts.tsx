'use client'

import { format, parseISO } from 'date-fns'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { naira, nairaCompact } from '@/lib/format'

/* Loaded with next/dynamic from the screens that use it, so recharts never ships to pages without charts. */

export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)']
const GRID = 'var(--line)'
const TICK = { fontSize: 11, fill: 'var(--ink-3)' }

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

function Card({ title, rows, footer }: { title: string; rows: { label: string; value: string; color?: string }[]; footer?: { label: string; value: string } }) {
  return (
    <div className="min-w-44 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <div className="mb-1.5 font-medium">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 py-0.5">
          {r.color && <span className="size-2 rounded-sm" style={{ background: r.color }} />}
          <span className="text-ink-2">{r.label}</span>
          <span className="num ml-auto pl-3">{r.value}</span>
        </div>
      ))}
      {footer && (
        <div className="mt-1 flex border-t border-line pt-1 font-medium">
          {footer.label}
          <span className="num ml-auto">{footer.value}</span>
        </div>
      )}
    </div>
  )
}

export function RevenueChart({ data, height = 250 }: { data: { date: string; rooms: number; fnb: number; other: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} barCategoryGap="22%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" tick={TICK} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d) => format(parseISO(d), 'd MMM')} />
        <YAxis tick={TICK} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => nairaCompact(v)} />
        <Tooltip
          cursor={{ fill: 'rgba(239,186,10,0.08)' }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <Card
                title={format(parseISO(String(label)), 'EEEE d MMM')}
                rows={[
                  { label: 'Rooms', value: naira(Number(payload[0]?.payload.rooms)), color: SERIES[0] },
                  { label: 'Food & beverage', value: naira(Number(payload[0]?.payload.fnb)), color: SERIES[1] },
                  { label: 'Other', value: naira(Number(payload[0]?.payload.other)), color: SERIES[2] },
                ]}
                footer={{ label: 'Total', value: naira(Number(payload[0]?.payload.rooms) + Number(payload[0]?.payload.fnb) + Number(payload[0]?.payload.other)) }}
              />
            ) : null
          }
        />
        <Bar dataKey="rooms" stackId="a" fill={SERIES[0]} maxBarSize={22} />
        <Bar dataKey="fnb" stackId="a" fill={SERIES[1]} maxBarSize={22} />
        <Bar dataKey="other" stackId="a" fill={SERIES[2]} maxBarSize={22} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function TrendChart({ data, format: fmt, label, color = SERIES[0]!, height = 210, domain }: { data: { date: string; value: number }[]; format: (v: number) => string; label: string; color?: string; height?: number; domain?: [number | 'auto', number | 'auto'] }) {
  const id = `wash-${label.replace(/\W/g, '')}`
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="date" tick={TICK} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={(d) => format(parseISO(d), 'd MMM')} />
        <YAxis tick={TICK} tickLine={false} axisLine={false} width={52} tickFormatter={fmt} domain={domain ?? ['auto', 'auto']} />
        <Tooltip content={({ active, payload, label: l }) => (active && payload?.length ? <Card title={format(parseISO(String(l)), 'EEEE d MMM')} rows={[{ label, value: fmt(Number(payload[0]?.value)), color }]} /> : null)} />
        <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} activeDot={{ r: 4, stroke: 'var(--surface)', strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function RankedBars({ data, color = SERIES[0]!, format: fmt = naira }: { data: { label: string; value: number }[]; color?: string; format?: (v: number) => string }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  const total = data.reduce((s, d) => s + d.value, 0) || 1
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label} className="grid grid-cols-[110px_1fr] items-center gap-3 text-xs" title={`${d.label}: ${fmt(d.value)} (${((d.value / total) * 100).toFixed(1)}%)`}>
          <span className="truncate text-ink-2">{d.label}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="h-2.5 rounded-sm" style={{ width: `calc((100% - 120px) * ${d.value / max})`, background: color, minWidth: 2 }} />
            <span className="num shrink-0 text-ink">
              {fmt(d.value)} <span className="text-ink-3">· {((d.value / total) * 100).toFixed(0)}%</span>
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}
