'use client'

import { ArrowRight, CalendarDays, Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { cn } from '@/components/ui'
import { nightsBetween, shift, todayISO } from '@/lib/dates'

export function BookingBar({ className, compact }: { className?: string; compact?: boolean }) {
  const router = useRouter()
  const [today, setToday] = useState('')
  const [checkIn, setIn] = useState('')
  const [checkOut, setOut] = useState('')
  const [adults, setAdults] = useState('2')
  useEffect(() => {
    const t = todayISO()
    setToday(t)
    setIn(t)
    setOut(shift(t, 2))
  }, [])
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0
  const field = 'flex min-w-0 flex-1 flex-col justify-center px-5 py-3 text-left'
  const label = 'eyebrow flex items-center gap-1.5 text-[10px] text-ink-3'
  const input = 'mt-1 w-full bg-transparent text-[15px] font-medium text-ink outline-none [color-scheme:light] dark:[color-scheme:dark]'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        router.push(`/book?in=${checkIn}&out=${checkOut}&adults=${adults}`)
      }}
      // `cn` does not resolve conflicting Tailwind classes, so the compact (stacked) layout is chosen here, not overridden by callers.
      className={cn('flex w-full flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-pop', !compact && 'md:flex-row md:divide-x md:divide-y-0', className)}
    >
      <label className={field}>
        <span className={label}><CalendarDays className="size-3" />Check-in</span>
        <input type="date" required min={today} value={checkIn} onChange={(e) => { setIn(e.target.value); if (checkOut <= e.target.value) setOut(shift(e.target.value, 1)) }} className={input} aria-label="Check-in date" />
      </label>
      <label className={field}>
        <span className={label}><CalendarDays className="size-3" />Check-out</span>
        <input type="date" required min={checkIn ? shift(checkIn, 1) : today} value={checkOut} onChange={(e) => setOut(e.target.value)} className={input} aria-label="Check-out date" />
      </label>
      <label className={cn(field, !compact && 'md:max-w-44')}>
        <span className={label}><Users className="size-3" />Guests</span>
        <select value={adults} onChange={(e) => setAdults(e.target.value)} className={cn(input, 'appearance-none bg-surface')} aria-label="Guests">
          {[1, 2].map((n) => <option key={n} value={n}>{n} adult{n > 1 ? 's' : ''}</option>)}
        </select>
      </label>
      <button type="submit" className={cn('flex items-center justify-center gap-2 bg-gold px-7 py-4 text-[14px] font-semibold text-on-gold transition-colors hover:bg-gold-hover', compact ? '' : 'md:min-w-52')}>
        {nights > 0 ? `Check ${nights} night${nights > 1 ? 's' : ''}` : 'Check availability'} <ArrowRight className="size-4" />
      </button>
    </form>
  )
}
