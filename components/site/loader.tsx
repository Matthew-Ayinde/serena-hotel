'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/components/ui'

/**
 * Branded loading screen for the public site: the hotel mark inside a slowly orbiting gold ring,
 * a soft breathing halo, a rotating caption and a gold hairline sweep.
 * Motion is reduced automatically for visitors who ask for less (see globals.css).
 */
export function SiteLoader({ messages = ['One moment'], className }: { messages?: string[]; className?: string }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (messages.length < 2) return
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 2200)
    return () => clearInterval(t)
  }, [messages.length])

  return (
    <div role="status" aria-live="polite" className={cn('flex min-h-[72vh] flex-col items-center justify-center px-6 pt-24 pb-16', className)}>
      <div className="relative flex size-36 items-center justify-center">
        <span aria-hidden className="animate-breathe absolute inset-3 rounded-full bg-[radial-gradient(circle,var(--gold)_0%,transparent_68%)] opacity-40 blur-xl" />
        <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full">
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--gold-line)" strokeWidth="0.6" />
          <circle cx="50" cy="50" r="40" fill="none" stroke="var(--gold-line)" strokeWidth="0.4" strokeDasharray="0.6 3.4" />
          <g className="animate-orbit">
            <circle cx="50" cy="50" r="46" fill="none" stroke="var(--gold)" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="62 227" transform="rotate(-167 50 50)" />
            <circle cx="50" cy="4" r="1.9" fill="var(--gold)" />
          </g>
        </svg>
        <img src="/images/brand/logo.png" alt="" aria-hidden width={150} height={150} className="relative size-[68px] rounded-[16px] object-cover shadow-[0_10px_30px_-12px_rgba(122,92,0,0.55)] ring-1 ring-gold/40" />
      </div>

      <div className="eyebrow mt-9 text-gold-ink">Serena Hotel and Suites</div>
      <p key={i} className="animate-caption mt-3 min-h-[1.4em] text-center font-display text-[26px] leading-tight text-ink sm:text-[30px]">
        {messages[i]}
        <span className="text-gold">…</span>
      </p>

      <div aria-hidden className="relative mt-7 h-px w-44 overflow-hidden bg-gold-line">
        <span className="animate-sweep absolute inset-y-0 left-0 w-2/5 bg-[linear-gradient(90deg,transparent,var(--gold),transparent)]" />
      </div>
      <span className="sr-only">Loading</span>
    </div>
  )
}
