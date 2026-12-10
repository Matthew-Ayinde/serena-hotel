'use client'

import { useEffect, useRef, useState } from 'react'
import { METRICS } from '@/lib/content'

/** Shows 0 and counts up to `to` the moment the figure comes into view (also when it is
    already on screen at page load). The final number is always in the page as screen-reader
    text, so assistive tech and search engines read the real figure. */
function CountUp({ to, suffix }: { to: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [n, setN] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(to)
      return
    }
    let frame = 0
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return
        io.disconnect()
        const start = performance.now()
        const tick = (t: number) => {
          const p = Math.min(1, (t - start) / 2000)
          setN(Math.round(to * (1 - Math.pow(1 - p, 3))))
          if (p < 1) frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
      },
      { threshold: 0.35 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [to])

  return (
    <>
      <span className="sr-only">{`${to}${suffix}`}</span>
      <span ref={ref} aria-hidden="true" className="tabular-nums">
        {n}
        <span className="text-gold/80">{suffix}</span>
      </span>
    </>
  )
}

export function Metrics() {
  return (
    <dl className="grid grid-cols-2 gap-y-12 lg:grid-cols-4">
      {METRICS.map((m, i) => (
        <div key={m.label} className={`flex flex-col items-center px-4 text-center ${i % 2 ? 'border-l border-cream/15' : ''} ${i === 2 ? 'lg:border-l lg:border-cream/15' : ''}`}>
          <dd className="font-display text-[56px] leading-none text-gold sm:text-[76px] lg:text-[88px]">
            <CountUp to={m.value} suffix={m.suffix} />
          </dd>
          <div className="mt-5 h-px w-8 bg-gold/60" />
          <dt className="eyebrow mt-4 text-[11px] text-cream/75 sm:text-[12px]">{m.label}</dt>
        </div>
      ))}
    </dl>
  )
}
