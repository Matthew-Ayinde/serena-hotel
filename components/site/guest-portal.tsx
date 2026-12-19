'use client'

import { CalendarClock, CheckCircle2, CreditCard, KeyRound, LogIn, XCircle } from 'lucide-react'
import Image from '@/components/site/hotel-image'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Callout, Checkbox, Field, Input, Select, Spinner, Textarea, cn } from '@/components/ui'
import { ID_TYPES } from '@/lib/defaults'
import { fmtDate, nightsBetween, shift } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { clock, stayTerms } from '@/lib/policies'
import type { HotelProfile, Reservation } from '@/lib/types'
import { HoldBanner, HoldExpired } from './hold'
import { SiteLoader } from './loader'
import { confirmPayment, openCheckout, preloadPaystack, type CheckoutStart, type PayMode } from './checkout'

type Booking = {
  hotel: HotelProfile
  today: string
  reservation: Reservation & { plan: string; nights: number; typeName?: string; image?: string }
  guest: { firstName: string; lastName: string; email: string; phone: string }
  charges: { date: string; desc: string; amount: number }[]
  payments: { time: string; method: string; amount: number }[]
  totals: { total: number; paid: number; balance: number }
  surveyDone: boolean
  checkout?: { mode: PayMode }
  hold?: { until: string; active: boolean; expired: boolean }
}

async function post(url: string, body: unknown) {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => r.json())
    .catch(() => ({ ok: false, error: 'Network error. Please try again.' }))
}

const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[13.5px] font-semibold disabled:opacity-50'

export function GuestPortal() {
  const params = useSearchParams()
  const [ref, setRef] = useState(params.get('ref') ?? '')
  const [email, setEmail] = useState('')
  const [challenge, setChallenge] = useState('')
  const [masked, setMasked] = useState('')
  const [devCode, setDevCode] = useState<string>()
  const [code, setCode] = useState('')
  const [b, setB] = useState<Booking | null>(null)
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [panel, setPanel] = useState<null | 'checkin' | 'dates' | 'cancel'>(null)
  const [paying, setPaying] = useState<false | 'starting' | 'popup' | 'confirming'>(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/portal/booking', { cache: 'no-store' }).then((x) => x.json()).catch(() => ({ ok: false }))
    if (r.ok) {
      setB(r)
      preloadPaystack(r.checkout?.mode)
    }
    setChecking(false)
    return r.ok
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const start = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    const r = await post('/api/portal/start', { ref, email })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setChallenge(r.challenge)
    setMasked(r.email)
    setDevCode(r.devCode)
  }
  const verify = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    const r = await post('/api/portal/verify', { challenge, code })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    await load()
  }
  const act = async (type: string, payload: Record<string, unknown>, ok: string) => {
    setBusy(true)
    setError(undefined)
    const r = await post('/api/portal/action', { type, payload })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setNotice(ok)
    setPanel(null)
    await load()
  }

  const payBalance = async () => {
    if (paying) return
    setPaying('starting')
    setError(undefined)
    setNotice(undefined)
    const start = (await post('/api/portal/pay', {})) as CheckoutStart
    if (!start.ok) {
      setPaying(false)
      return setError(start.error)
    }
    setPaying('popup')
    let how: Awaited<ReturnType<typeof openCheckout>>
    try {
      how = await openCheckout(start)
    } catch (e) {
      setPaying(false)
      return setError((e as Error).message)
    }
    if (how === 'redirected') return
    if (how === 'cancelled') {
      setPaying(false)
      return setNotice('Payment cancelled. You have not been charged.')
    }
    setPaying('confirming')
    const o = await confirmPayment(start.reference)
    setPaying(false)
    if (o.status === 'done') setNotice(b?.hold?.active ? `Payment of ${naira(o.amount ?? start.amount)} received. Your reservation is secured and your booking is confirmed. A confirmation is on its way by email.` : `Payment of ${naira(o.amount ?? start.amount)} received. Thank you, a receipt is on its way.`)
    else if (o.status === 'processing' || o.status === 'unpaid') setError(`We are still confirming your payment with Paystack. It will show here shortly, so please don't pay again. Reference: ${start.reference}`)
    else setError(o.error ?? 'We could not confirm your payment. Please contact the hotel.')
    await load()
  }

  if (checking) return <SiteLoader messages={['Opening your booking', 'Gathering your stay details']} />

  if (!b)
    return (
      <section className="mx-auto max-w-md px-5 pt-36 pb-24">
        <div className="eyebrow text-gold-ink">Manage booking</div>
        <h1 className="mt-3 font-display text-[42px] leading-tight">Find your booking</h1>
        <p className="mt-2 text-[15px] text-ink-2">View your stay, pay a balance, check in online, change your dates or cancel.</p>
        {!challenge ? (
          <form onSubmit={start} className="mt-8 space-y-4">
            <Field label="Booking reference"><Input value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="e.g. SH-24901" className="h-11 font-mono" required /></Field>
            <Field label="Email used to book"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" required autoComplete="email" /></Field>
            {error && <Callout tone="danger">{error}</Callout>}
            <button type="submit" disabled={busy} className={cn(btn, 'w-full bg-gold text-on-gold hover:bg-gold-hover')}>{busy ? <Spinner /> : <LogIn className="size-4" />}Send me a code</button>
          </form>
        ) : (
          <form onSubmit={verify} className="mt-8 space-y-4">
            <Callout tone="gold" icon={<KeyRound className="size-4" />}>We emailed a 6-digit code to {masked}.{devCode ? ` (Email isn't configured yet: your code is ${devCode}.)` : ''}</Callout>
            <Field label="6-digit code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="num h-12 text-center text-xl tracking-[0.5em]" autoFocus /></Field>
            {error && <Callout tone="danger">{error}</Callout>}
            <button type="submit" disabled={busy || code.length < 6} className={cn(btn, 'w-full bg-gold text-on-gold hover:bg-gold-hover')}>{busy && <Spinner />}Open my booking</button>
          </form>
        )}
      </section>
    )

  const r = b.reservation
  const upcoming = r.status === 'confirmed'
  const canCheckIn = upcoming && r.checkIn <= shift(b.today, 7) && !r.preCheckIn
  const terms = stayTerms(r, b.hotel.checkInTime)
  const held = !!b.hold?.active
  const unpaid = held && b.totals.paid <= 0
  const statusLabel = held ? 'Reserved · awaiting payment' : b.hold?.expired ? 'Expired' : { confirmed: 'Confirmed', checked_in: 'In house', checked_out: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' }[r.status]

  return (
    <section className="mx-auto max-w-5xl px-5 pt-32 pb-24 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow text-gold-ink">Booking {r.code} · {statusLabel}</div>
          <h1 className="mt-2 font-display text-[40px] leading-tight">Hello, {b.guest.firstName}.</h1>
        </div>
        <button type="button" onClick={async () => { await post('/api/portal/logout', {}); setB(null); setChallenge(''); setCode('') }} className="text-[13px] text-ink-3 hover:text-ink">Not you? Sign out</button>
      </div>
      {held && <HoldBanner until={b.hold!.until} onExpire={load} className="mt-6" />}
      {b.hold?.expired && <HoldExpired rebookUrl={`/book?in=${r.checkIn}&out=${r.checkOut}&type=${r.typeId}`} className="mt-6" />}
      {notice && <Callout tone="ok" icon={<CheckCircle2 className="size-4" />} className="mt-5">{notice}</Callout>}
      {error && <Callout tone="danger" className="mt-5">{error}</Callout>}
      <div className="grid-cols-1 mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="overflow-hidden rounded-[22px] border border-line bg-surface">
          {r.image && <div className="relative aspect-[16/7]"><Image src={r.image} alt={r.typeName ?? ''} fill sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" /></div>}
          <div className="p-6">
            <h2 className="font-display text-[28px]">{r.typeName}</h2>
            <p className="text-[13px] text-ink-2">{r.plan} · {plural(r.adults, 'adult')}{r.children ? `, ${plural(r.children, 'child', 'children')}` : ''}</p>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5 text-[14px] sm:grid-cols-3">
              <div><div className="text-xs text-ink-3">Check-in</div><div className="font-medium">{fmtDate(r.checkIn, 'EEE d MMM yyyy')}</div><div className="text-xs text-ink-3">from {clock(b.hotel.checkInTime)}</div></div>
              <div><div className="text-xs text-ink-3">Check-out</div><div className="font-medium">{fmtDate(r.checkOut, 'EEE d MMM yyyy')}</div><div className="text-xs text-ink-3">by {clock(b.hotel.checkOutTime)}</div></div>
              <div><div className="text-xs text-ink-3">Nights</div><div className="font-medium">{r.nights}</div></div>
            </div>
            {r.preCheckIn && <Callout tone="ok" className="mt-5">Online check-in done. Arrival around {r.preCheckIn.eta}. Your key will be ready at the desk.</Callout>}
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-[22px] border border-line bg-surface p-6">
            <dl className="space-y-1.5 text-[14px]">
              <div className="flex justify-between"><dt className="text-ink-2">Stay total</dt><dd className="num">{naira(b.totals.total)}</dd></div>
              <div className="flex justify-between text-ok"><dt>Paid</dt><dd className="num">{naira(-b.totals.paid)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-[16px] font-semibold"><dt>{b.totals.balance > 0 ? 'Balance due' : 'Balance'}</dt><dd className="num">{naira(Math.max(0, b.totals.balance))}</dd></div>
            </dl>
            {b.totals.balance > 0 && (r.status === 'confirmed' || r.status === 'checked_in') && (
              <>
                <button type="button" disabled={busy || !!paying || b.checkout?.mode === 'off'} onClick={payBalance} aria-busy={!!paying} className={cn(btn, 'mt-5 w-full bg-gold text-on-gold hover:bg-gold-hover')}>
                  {paying ? <><Spinner />{paying === 'confirming' ? 'Confirming payment…' : paying === 'popup' ? 'Waiting for Paystack…' : 'Preparing checkout…'}</> : <><CreditCard className="size-4" />{held ? `Pay ${naira(b.totals.balance)} to secure your room` : `Pay ${naira(b.totals.balance)} with Paystack`}</>}
                </button>
                {b.checkout?.mode === 'test' && <p className="mt-2 text-center text-xs text-ink-3">Test mode: card 4084 0840 8408 4081, any future expiry, CVV 408.</p>}
                {b.checkout?.mode === 'simulated' && <p className="mt-2 text-center text-xs text-ink-3">Demo mode: the payment is simulated.</p>}
                {b.checkout?.mode === 'off' && <p className="mt-2 text-center text-xs text-ink-3">Online payment is unavailable right now. Please pay at the hotel.</p>}
              </>
            )}
          </div>
          {upcoming && (
            <div className="grid gap-2">
              {canCheckIn && !held && <button type="button" onClick={() => setPanel('checkin')} className={cn(btn, 'bg-ink text-canvas')}><CheckCircle2 className="size-4" />Check in online</button>}
              {terms.canMove && <button type="button" onClick={() => setPanel('dates')} className={cn(btn, 'border border-line-strong hover:bg-sunken')}><CalendarClock className="size-4" />Change dates</button>}
              <button type="button" onClick={() => setPanel('cancel')} className={cn(btn, 'text-danger hover:bg-danger-soft')}><XCircle className="size-4" />Cancel booking</button>
            </div>
          )}
          {r.status === 'checked_out' && !b.surveyDone && <Callout tone="gold">Thank you for staying with us. Look out for a short feedback email.</Callout>}
        </div>
      </div>
      {panel === 'checkin' && <CheckinPanel busy={busy} onClose={() => setPanel(null)} onSubmit={(p) => act('portal.precheckin', p, 'Online check-in complete. See you soon!')} />}
      {panel === 'dates' && <DatesPanel r={r} today={b.today} busy={busy} onClose={() => setPanel(null)} onSubmit={(p) => act('portal.changeDates', p, 'Your dates have been changed. A confirmation is on its way.')} />}
      {panel === 'cancel' && (
        <div className="mt-6 rounded-[22px] border border-danger/30 bg-danger-soft p-6 text-danger">
          <h3 className="font-display text-[26px]">Cancel this booking?</h3>
          <p className="mt-1 text-[14px]">
            {unpaid
              ? 'Nothing has been paid on this reservation, so there is nothing to lose. The room will be released straight away.'
              : terms.stage === 'closed'
                ? `The check-in time of ${clock(b.hotel.checkInTime)} on your arrival day has passed, so cancelling now is treated as a no-show. The ${naira(b.totals.paid)} paid is not refundable.`
                : terms.canMove
                  ? `Payments are non-refundable, so cancelling forfeits the ${naira(b.totals.paid)} paid. Instead, you can move your stay to another date, subject to availability.`
                  : `${terms.reason} Cancelling forfeits the ${naira(b.totals.paid)} paid.`}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {!unpaid && terms.canMove && <button type="button" onClick={() => setPanel('dates')} className={cn(btn, 'bg-ink text-canvas')}><CalendarClock className="size-4" />Move my dates instead</button>}
            <button type="button" disabled={busy} onClick={() => act('portal.cancel', {}, unpaid ? 'Your reservation has been cancelled and the room released. A confirmation is on its way.' : 'Your booking has been cancelled. A confirmation is on its way.')} className={cn(btn, 'bg-danger text-white')}>{busy && <Spinner />}{unpaid ? 'Cancel reservation' : 'Cancel without refund'}</button>
            <button type="button" onClick={() => setPanel(null)} className={cn(btn, 'border border-danger/30')}>Keep it</button>
          </div>
          <p className="mt-3 text-xs">See our <a href="/policies#cancellation" className="underline">cancellation policy</a>.</p>
        </div>
      )}
    </section>
  )
}

function CheckinPanel({ busy, onClose, onSubmit }: { busy: boolean; onClose: () => void; onSubmit: (p: Record<string, unknown>) => void }) {
  const [f, setF] = useState({ eta: '14:00', idType: ID_TYPES[0]!, idNumber: '', requests: '', pickup: false })
  return (
    <div className="mt-6 rounded-[22px] border border-line bg-surface p-6">
      <h3 className="font-display text-[28px]">Check in online</h3>
      <p className="mt-1 text-[14px] text-ink-2">Save time at the desk. Bring the same ID with you.</p>
      <div className="grid-cols-1 mt-5 grid gap-4 sm:grid-cols-3">
        <Field label="Arrival time"><Select value={f.eta} onChange={(e) => setF({ ...f, eta: e.target.value })} className="h-11">{['13:00', '14:00', '15:00', '17:00', '19:00', '21:00', '23:00'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="ID document"><Select value={f.idType} onChange={(e) => setF({ ...f, idType: e.target.value })} className="h-11">{ID_TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="ID number"><Input value={f.idNumber} onChange={(e) => setF({ ...f, idNumber: e.target.value })} className="h-11" /></Field>
      </div>
      <Field label="Requests" className="mt-4"><Textarea rows={2} value={f.requests} onChange={(e) => setF({ ...f, requests: e.target.value })} placeholder="High floor, extra pillows, celebrating something…" /></Field>
      <Checkbox className="mt-4" checked={f.pickup} onChange={(v) => setF({ ...f, pickup: v })} label="Add an airport pickup (added to your bill)" />
      <div className="mt-5 flex gap-2">
        <button type="button" disabled={busy || f.idNumber.trim().length < 4} onClick={() => onSubmit(f)} className={cn(btn, 'bg-gold text-on-gold hover:bg-gold-hover')}>{busy && <Spinner />}Complete online check-in</button>
        <button type="button" onClick={onClose} className={cn(btn, 'border border-line-strong')}>Close</button>
      </div>
    </div>
  )
}

function DatesPanel({ r, today, busy, onClose, onSubmit }: { r: Reservation; today: string; busy: boolean; onClose: () => void; onSubmit: (p: Record<string, unknown>) => void }) {
  const [checkIn, setIn] = useState(r.checkIn)
  const [checkOut, setOut] = useState(r.checkOut)
  return (
    <div className="mt-6 rounded-[22px] border border-line bg-surface p-6">
      <h3 className="font-display text-[28px]">Change your dates</h3>
      <p className="mt-1 text-[14px] text-ink-2">Subject to availability. The stay is repriced for your new dates. If they cost more, the difference is added to your balance; payments already made are not refunded.</p>
      <div className="grid-cols-1 mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Check-in"><Input type="date" min={today} value={checkIn} onChange={(e) => { setIn(e.target.value); if (checkOut <= e.target.value) setOut(shift(e.target.value, 1)) }} className="h-11" /></Field>
        <Field label="Check-out" hint={`${plural(Math.max(0, nightsBetween(checkIn, checkOut)), 'night')}`}><Input type="date" min={shift(checkIn, 1)} value={checkOut} onChange={(e) => setOut(e.target.value)} className="h-11" /></Field>
      </div>
      <div className="mt-5 flex gap-2">
        <button type="button" disabled={busy} onClick={() => onSubmit({ checkIn, checkOut })} className={cn(btn, 'bg-gold text-on-gold hover:bg-gold-hover')}>{busy && <Spinner />}Change dates</button>
        <button type="button" onClick={onClose} className={cn(btn, 'border border-line-strong')}>Close</button>
      </div>
    </div>
  )
}
