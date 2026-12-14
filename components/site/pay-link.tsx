'use client'

import { CheckCircle2, Lock } from 'lucide-react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Callout, Spinner } from '@/components/ui'
import { fmtDate } from '@/lib/dates'
import { naira } from '@/lib/format'
import { HoldBanner, HoldExpired, PayChoice } from './hold'
import { SiteLoader } from './loader'
import { confirmPayment, openCheckout, postJSON, preloadPaystack, type CheckoutStart, type PayMode } from './checkout'

type LinkInfo = { code: string; amount: number; settled: boolean; note?: string; first?: string; checkIn: string; checkOut: string; mode: PayMode; hold?: { until: string; deposit: number }; expired?: boolean; rebookUrl: string }

export function PayLink() {
  const { token } = useParams<{ token: string }>()
  const [d, setD] = useState<LinkInfo | null>(null)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [state, setState] = useState<'idle' | 'starting' | 'popup' | 'confirming' | 'done'>('idle')
  const [paid, setPaid] = useState<{ amount: number; balance?: number; secured?: boolean }>()
  const [option, setOption] = useState<'full' | 'deposit'>('full')

  const load = useCallback(() => {
    fetch(`/api/public/paylink?t=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((x) => {
        if (!x.ok) return setError(x.error)
        setD(x)
        preloadPaystack(x.mode)
      })
      .catch(() => setError('Network error. Please refresh the page.'))
  }, [token])
  useEffect(() => {
    load()
  }, [load])
  const reload = useCallback(() => setTimeout(load, 5_000), [load])

  const pay = async () => {
    if (state !== 'idle') return
    setError(undefined)
    setNotice(undefined)
    setState('starting')
    const start = await postJSON<CheckoutStart>('/api/public/paylink', { t: token, option: d?.hold ? option : 'full' })
    if (!start.ok) {
      setState('idle')
      return setError(start.error)
    }
    setState('popup')
    let how: Awaited<ReturnType<typeof openCheckout>>
    try {
      how = await openCheckout(start)
    } catch (e) {
      setState('idle')
      return setError((e as Error).message)
    }
    if (how === 'redirected') return
    if (how === 'cancelled') {
      setState('idle')
      return setNotice('Payment cancelled. You have not been charged.')
    }
    setState('confirming')
    const o = await confirmPayment(start.reference)
    if (o.status === 'done') {
      setPaid({ amount: o.amount ?? start.amount, balance: o.result?.balance as number | undefined, secured: !!d?.hold })
      return setState('done')
    }
    setState('idle')
    if (o.status === 'processing' || o.status === 'unpaid') setError(`We are still confirming your payment with Paystack. You will get a receipt by email once it is confirmed, so please don't pay again. Reference: ${start.reference}`)
    else setError(o.error ?? 'We could not confirm your payment. Please contact the hotel.')
  }

  const busy = state === 'starting' || state === 'popup' || state === 'confirming'
  return (
    <section className="mx-auto max-w-md px-5 pt-36 pb-24">
      {error && <Callout tone="danger" className="mb-4">{error}</Callout>}
      {!d && !error && <SiteLoader messages={['Preparing your secure payment']} className="min-h-[50vh] pt-0" />}
      {d && state !== 'done' && (
        <div className="rounded-[22px] border border-line bg-surface p-7">
          <div className="eyebrow text-gold-ink">Booking {d.code}</div>
          <h1 className="mt-2 font-display text-[34px] leading-tight">{d.expired || d.settled ? `Hello ${d.first ?? ''}`.trim() : d.hold ? `Hello ${d.first ?? 'there'}, secure your room` : `Hello ${d.first ?? 'there'}, complete your payment`}</h1>
          <p className="mt-2 text-[14px] text-ink-2">{fmtDate(d.checkIn, 'EEE d MMM')} – {fmtDate(d.checkOut, 'EEE d MMM yyyy')}</p>
          {d.expired ? (
            <HoldExpired rebookUrl={d.rebookUrl} className="mt-6" />
          ) : d.settled ? (
            <Callout tone="ok" className="mt-6">{d.note ?? 'Nothing to pay. This booking is fully paid.'}</Callout>
          ) : (
            <>
              {d.hold && <HoldBanner until={d.hold.until} onExpire={reload} className="mt-6" />}
              {d.hold && d.hold.deposit > 0 && d.hold.deposit < d.amount ? (
                <div className="mt-5"><PayChoice full={d.amount} deposit={d.hold.deposit} value={option} onChange={setOption} /></div>
              ) : (
                <div className="num mt-6 font-display text-[44px]">{naira(d.amount)}</div>
              )}
              {notice && <Callout tone="gold" className="mt-4">{notice}</Callout>}
              <button type="button" disabled={busy || d.mode === 'off'} onClick={pay} aria-busy={busy} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-70">
                {busy ? <><Spinner />{state === 'confirming' ? 'Confirming payment…' : state === 'popup' ? 'Waiting for Paystack…' : 'Preparing checkout…'}</> : <><Lock className="size-4" />{d.hold ? `Pay ${naira(option === 'deposit' && d.hold.deposit > 0 && d.hold.deposit < d.amount ? d.hold.deposit : d.amount)} securely` : 'Pay securely with Paystack'}</>}
              </button>
              <p className="mt-3 text-center text-xs text-ink-3">
                {d.mode === 'test' && 'Test mode: card 4084 0840 8408 4081, any future expiry, CVV 408. No real money moves.'}
                {d.mode === 'simulated' && 'Demo mode: Paystack keys are not set, so the payment is simulated.'}
                {d.mode === 'live' && 'Card, bank transfer, USSD or bank app. We never see your card details.'}
                {d.mode === 'off' && 'Online payment is unavailable right now. Please contact the hotel.'}
              </p>
            </>
          )}
        </div>
      )}
      {state === 'done' && paid && (
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-12 text-ok" />
          <h1 className="mt-4 font-display text-[36px]">{paid.secured ? "You're booked" : 'Payment received'}</h1>
          {paid.secured && <p className="mt-2 text-[14px] font-medium text-ink">Your reservation is secured and booking {d?.code} is confirmed.</p>}
          <p className="mt-2 text-[14px] text-ink-2">Thank you. {naira(paid.amount)} has been added to booking {d?.code}{paid.balance !== undefined && paid.balance > 0 ? `, leaving ${naira(paid.balance)} to pay${paid.secured ? ' at check-in' : ''}` : ''}. {paid.secured ? 'Your booking confirmation is on its way to your email.' : 'A receipt is on its way to your email.'}</p>
          {paid.secured && d && <Link href={`/manage?ref=${encodeURIComponent(d.code)}`} className="mt-6 inline-flex h-11 items-center rounded-full bg-gold px-6 text-[13.5px] font-semibold text-on-gold hover:bg-gold-hover">Manage booking & check in online</Link>}
        </div>
      )}
    </section>
  )
}
