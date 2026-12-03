'use client'

import { useId } from 'react'
import { cn } from '@/components/ui'

/** A tiny trend line with a soft wash. Pure SVG, so it renders instantly and needs no chart library. */
export function Sparkline({ data, color = 'var(--gold)', height = 40, className }: { data: number[]; color?: string; height?: number; className?: string }) {
  const id = useId().replace(/:/g, '')
  if (data.length < 2) return <div style={{ height }} className={className} />
  const w = 120
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - 3 - ((v - min) / span) * (height - 8)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const last = pts[pts.length - 1]!
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={cn('w-full overflow-visible', className)} style={{ height }} aria-hidden>
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#sp-${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r={2.6} fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Occupancy ring: a gold arc on a faint track, drawn in on mount. */
export function Ring({ value, size = 168, stroke = 10, children, className }: { value: number; size?: number; stroke?: number; children?: React.ReactNode; className?: string }) {
  const r = (size - stroke) / 2
  const len = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className={cn('relative shrink-0', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={stroke} />
        {/* quarter ticks */}
        {[0, 0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1={size - stroke / 2 - 1} x2={size - stroke * 1.6} y1={size / 2} y2={size / 2} stroke="currentColor" strokeOpacity={0.25} strokeWidth={1} transform={`rotate(${t * 360} ${size / 2} ${size / 2})`} />
        ))}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--gold)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - v)}
          className="animate-ring"
          style={{ ['--ring-len' as string]: len, filter: 'drop-shadow(0 0 10px rgba(239,186,10,0.35))' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

/** Thin progress meter. */
export function Meter({ value, tone = 'gold', className }: { value: number; tone?: 'gold' | 'info' | 'ok' | 'warn'; className?: string }) {
  const bg = { gold: 'bg-gold', info: 'bg-info', ok: 'bg-ok', warn: 'bg-warn' }[tone]
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-sunken ring-1 ring-line ring-inset', className)} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className={cn('h-full rounded-full transition-[width] duration-700', bg)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}
