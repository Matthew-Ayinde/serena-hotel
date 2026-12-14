'use client'

import { CalendarX2, Hourglass } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { cn } from '@/components/ui'
import { fmtDeadline, timeLeft } from '@/lib/holds'
import { naira } from '@/lib/format'

/** Re-renders every `ms` so countdowns stay live. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/** The one place a guest sees how long their unpaid reservation is held for. */
export function HoldBanner({ until, onExpire, className, children }: { until: string; onExpire?: () => void; className?: string; children?: React.ReactNode }) {
  const now = useNow()
  const ms = new Date(until).getTime() - now
  const urgent = ms < 24 * 3_600_000
  const over = ms <= 0
  useEffect(() => {
    if (over) onExpire?.()
  }, [over, onExpire])
  return (
    <div role="status" className={cn('rounded-2xl border p-5', urgent ? 'border-warn/40 bg-warn-soft' : 'border-gold-line bg-gold-soft', className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full', urgent ? 'bg-warn/15 text-warn' : 'bg-gold/20 text-gold-ink')}><Hourglass className="size-4.5" /></span>
          <div>
            <div className={cn('text-[13px] font-semibold', urgent ? 'text-warn' : 'text-gold-ink')}>{over ? 'Payment deadline reached' : 'Reserved: awaiting payment'}</div>
            <div className="mt-0.5 text-[15px] font-semibold text-ink">Pay by {fmtDeadline(until)}</div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
              {over ? 'We are releasing this reservation now. Refresh in a moment for its status.' : 'Your room is held, and nothing has been charged. If payment is not received by the deadline, the reservation is cancelled automatically at no cost and the room is released.'}
            </p>
          </div>
        </div>
        {!over && (
          <div className="shrink-0 pl-12 sm:pl-0 sm:text-right">
            <div className="eyebrow text-[10px] text-ink-3">Time left</div>
            <div className={cn('num font-display text-[24px] leading-tight', urgent ? 'text-warn' : 'text-ink')}>{timeLeft(until, now)}</div>
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

/** Shown in place of payment when a hold ran out. */
export function HoldExpired({ rebookUrl, className }: { rebookUrl: string; className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-line bg-sunken p-5', className)}>
      <div className="flex items-start gap-3">
        <CalendarX2 className="mt-0.5 size-5 shrink-0 text-ink-3" />
        <div>
          <div className="text-[15px] font-semibold">This reservation has expired</div>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">We did not receive payment before the deadline, so the room was released. You have not been charged. Rooms may still be available for your dates.</p>
          <Link href={rebookUrl} className="mt-4 inline-flex h-10 items-center rounded-full bg-gold px-5 text-[13px] font-semibold text-on-gold hover:bg-gold-hover">Book again</Link>
        </div>
      </div>
    </div>
  )
}

/** Full balance vs. just enough to secure the hold. */
export function PayChoice({ full, deposit, value, onChange }: { full: number; deposit: number; value: 'full' | 'deposit'; onChange: (v: 'full' | 'deposit') => void }) {
  if (deposit <= 0 || deposit >= full) return null
  const opts = [
    ['full', 'Pay in full', full, 'Nothing to pay at the hotel'],
    ['deposit', 'Pay first night', deposit, `Secures your room · ${naira(full - deposit)} at check-in`],
  ] as const
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="How much to pay">
      {opts.map(([v, label, amt, note]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={cn('rounded-xl border p-4 text-left', value === v ? 'border-gold bg-gold-soft/50 ring-2 ring-gold/30' : 'border-line bg-surface')}>
          <div className="text-[13px] font-semibold">{label}</div>
          <div className="num mt-0.5 font-display text-[22px]">{naira(amt)}</div>
          <div className="text-[11.5px] text-ink-3">{note}</div>
        </button>
      ))}
    </div>
  )
}
