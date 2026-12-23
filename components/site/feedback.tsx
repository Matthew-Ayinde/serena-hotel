'use client'

import { CheckCircle2, Star } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useState } from 'react'
import { ActionButton, Callout, Textarea, cn } from '@/components/ui'

const ASPECTS = [['overall', 'Overall stay'], ['cleanliness', 'Cleanliness'], ['service', 'Service'], ['food', 'Food & drink']] as const

export function Feedback() {
  const { token } = useParams<{ token: string }>()
  const [r, setR] = useState<Record<string, number>>({ overall: 0, cleanliness: 0, service: 0, food: 0 })
  const [comment, setComment] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string>()
  const ready = Object.values(r).every((v) => v > 0)
  const send = async () => {
    const res = await fetch('/api/public/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, ...r, comment: comment || undefined }) }).then((x) => x.json()).catch(() => ({ ok: false, error: 'Network error' }))
    if (!res.ok) setError(res.error)
    else setDone(true)
  }
  if (done)
    return (
      <section className="mx-auto max-w-md px-5 pt-40 pb-24 text-center">
        <CheckCircle2 className="mx-auto size-12 text-ok" />
        <h1 className="mt-4 font-display text-[36px]">Thank you</h1>
        <p className="mt-2 text-[14px] text-ink-2">Every answer is read by our general manager. We hope to welcome you back soon.</p>
      </section>
    )
  return (
    <section className="mx-auto max-w-lg px-5 pt-36 pb-24">
      <h1 className="font-display text-[42px] leading-tight">How was your stay?</h1>
      <p className="mt-2 text-[15px] text-ink-2">It takes one minute and helps us get better.</p>
      <div className="mt-8 space-y-5">
        {ASPECTS.map(([k, label]) => (
          <div key={k} className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[15px] font-medium">{label}</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={`${label}: ${n} of 5`} onClick={() => setR({ ...r, [k]: n })} className="p-1">
                  <Star className={cn('size-7 transition-colors', n <= r[k]! ? 'fill-gold text-gold' : 'text-line-strong')} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Textarea rows={4} className="mt-6" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Anything you'd like to tell us?" />
      {error && <Callout tone="danger" className="mt-4">{error}</Callout>}
      <ActionButton type="button" disabled={!ready} onClick={send} className="mt-6 h-12 w-full rounded-full bg-gold font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-40">Send feedback</ActionButton>
    </section>
  )
}
