'use client'

import { CheckCircle2, Lock } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Callout, Spinner } from '@/components/ui'
import { fmtDate } from '@/lib/dates'
import { naira } from '@/lib/format'

export function PayLink() {
  const { token } = useParams<{ token: string }>()
  const [d, setD] = useState<{ code: string; amount: number; first?: string; checkIn: string; checkOut: string } | null>(null)
  const [error, setError] = useState<string>()
  const [state, setState] = useState<'idle' | 'paying' | 'done'>('idle')
  useEffect(() => {
    fetch(`/api/public/paylink?t=${encodeURIComponent(token)}`).then((r) => r.json()).then((x) => (x.ok ? setD(x) : setError(x.error))).catch(() => setError('Network error'))
  }, [token])
  const pay = async () => {
    setState('paying')
    await new Promise((r) => setTimeout(r, 1500))
    const r = await fetch('/api/public/paylink', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token }) }).then((x) => x.json()).catch(() => ({ ok: false, error: 'Network error' }))
    if (!r.ok) {
      setError(r.error)
      setState('idle')
    } else setState('done')
  }
  return (
    <section className="mx-auto max-w-md px-5 pt-36 pb-24">
      {error && <Callout tone="danger">{error}</Callout>}
      {!d && !error && <div className="flex justify-center"><Spinner className="size-6 text-gold" /></div>}
      {d && state !== 'done' && (
        <div className="rounded-[22px] border border-line bg-surface p-7">
          <div className="eyebrow text-gold-ink">Booking {d.code}</div>
          <h1 className="mt-2 font-display text-[34px] leading-tight">Hello {d.first}, complete your payment</h1>
          <p className="mt-2 text-[14px] text-ink-2">{fmtDate(d.checkIn, 'EEE d MMM')} – {fmtDate(d.checkOut, 'EEE d MMM yyyy')}</p>
          <div className="num mt-6 font-display text-[44px]">{naira(d.amount)}</div>
          <button type="button" disabled={state === 'paying'} onClick={pay} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-70">
            {state === 'paying' ? <><Spinner />Processing…</> : <><Lock className="size-4" />Pay securely with Paystack</>}
          </button>
          <p className="mt-3 text-center text-xs text-ink-3">Test mode: no money moves yet.</p>
        </div>
      )}
      {state === 'done' && (
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-12 text-ok" />
          <h1 className="mt-4 font-display text-[36px]">Payment received</h1>
          <p className="mt-2 text-[14px] text-ink-2">Thank you. A receipt is on its way to your email.</p>
        </div>
      )}
    </section>
  )
}
