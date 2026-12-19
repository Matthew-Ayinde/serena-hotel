'use client'

import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { naira } from '@/lib/format'
import { SiteLoader } from './loader'
import { abandonPayment, confirmPayment, type PayOutcome } from './checkout'

/** Paystack sends the guest here after its hosted checkout page (used when the popup cannot open). */
export function PayReturn() {
  const params = useSearchParams()
  const reference = params.get('reference') || params.get('trxref') || ''
  const cancelled = params.get('cancelled') === '1'
  const [o, setO] = useState<PayOutcome | null>(null)

  useEffect(() => {
    if (reference && cancelled) void abandonPayment(reference)
    if (!reference || cancelled) return
    let live = true
    confirmPayment(reference).then((r) => live && setO(r))
    return () => {
      live = false
    }
  }, [reference, cancelled])

  const wrap = (icon: React.ReactNode, title: string, body: React.ReactNode, actions?: React.ReactNode) => (
    <section className="mx-auto max-w-lg px-5 pt-36 pb-24 text-center">
      {icon}
      <h1 className="mt-4 font-display text-[38px] leading-tight">{title}</h1>
      <div className="mt-3 text-[15px] text-ink-2">{body}</div>
      {actions && <div className="mt-8 flex flex-wrap justify-center gap-3">{actions}</div>}
    </section>
  )
  const btn = 'inline-flex h-12 items-center rounded-full px-6 text-[14px] font-semibold'

  if (!reference) return wrap(<XCircle className="mx-auto size-12 text-danger" />, 'No payment found', 'This page needs a payment reference.', <Link href="/book" className={`${btn} bg-gold text-on-gold`}>Book a room</Link>)
  if (cancelled) return wrap(<XCircle className="mx-auto size-12 text-ink-3" />, 'Payment cancelled', 'You have not been charged. You can try again whenever you are ready.', <Link href="/book" className={`${btn} bg-gold text-on-gold`}>Back to booking</Link>)
  if (!o) return <SiteLoader messages={['Confirming your payment', 'Checking with Paystack', 'Almost there']} />

  const r = o.result ?? {}
  if (o.status === 'done' && o.kind === 'booking')
    return wrap(
      <CheckCircle2 className="mx-auto size-12 text-ok" />,
      "You're booked.",
      <>Booking reference <strong className="text-ink">{String(r.code)}</strong>. You paid {naira(Number(r.paid))}{Number(r.total) > Number(r.paid) ? `, and ${naira(Number(r.total) - Number(r.paid))} is due at check-in` : ''}. Your confirmation is on its way by email.</>,
      <Link href={`/manage?ref=${encodeURIComponent(String(r.code))}`} className={`${btn} bg-gold text-on-gold`}>Manage booking & check in online</Link>,
    )
  if (o.status === 'done')
    return wrap(
      <CheckCircle2 className="mx-auto size-12 text-ok" />,
      'Payment received',
      <>Thank you. {naira(Number(r.paid ?? o.amount))} has been added to booking {String(r.code ?? '')}. A receipt is on its way to your email.</>,
      <Link href="/manage" className={`${btn} border border-line-strong`}>View my booking</Link>,
    )
  if (o.status === 'refunded' || o.status === 'failed')
    return wrap(<XCircle className="mx-auto size-12 text-danger" />, o.status === 'refunded' ? 'Payment refunded' : 'We need to check this payment', o.error, <Link href="/contact" className={`${btn} border border-line-strong`}>Contact the hotel</Link>)
  if (o.status === 'unknown') return wrap(<XCircle className="mx-auto size-12 text-danger" />, 'Payment not found', o.error ?? 'We could not find this payment.', <Link href="/contact" className={`${btn} border border-line-strong`}>Contact the hotel</Link>)
  return wrap(
    <Clock className="mx-auto size-12 text-warn" />,
    'Still confirming',
    <>Paystack has not confirmed this payment yet. If you were charged, you will get an email as soon as it is confirmed, so please don&apos;t pay again. Reference <span className="num">{reference}</span>.</>,
    <button type="button" onClick={() => { setO(null); confirmPayment(reference).then(setO) }} className={`${btn} bg-gold text-on-gold`}>Check again</button>,
  )
}
