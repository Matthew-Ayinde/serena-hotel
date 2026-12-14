'use client'

import { ArrowLeft, BedDouble, BookmarkCheck, Check, CheckCircle2, CreditCard, Lock, Maximize2, Mountain, Users } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Callout, Checkbox, Field, Input, Select, Spinner, Textarea, cn } from '@/components/ui'
import { fmtDate, nightsBetween, shift, todayISO } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { HOLD_HOURS, fmtDeadline, holdDeadline } from '@/lib/holds'
import { withTaxes } from '@/lib/pricing'
import type { HotelProfile, RatePlanDef, RoomType } from '@/lib/types'
import { HoldBanner } from './hold'
import { SiteLoader } from './loader'
import { abandonPayment, confirmPayment, openCheckout, postJSON, preloadPaystack, type CheckoutStart, type PayMode } from './checkout'

type Info = { hotel: HotelProfile; today: string; taxes: { serviceRate: number; vatRate: number; levyRate: number }; cancellation: { freeHours: number }; plans: RatePlanDef[]; roomTypes: RoomType[]; extras: { id: string; label: string; note: string; price: number }[]; checkout?: { mode: PayMode } }
type PlanQuote = { id: string; name: string; description: string; minNights?: number; gross: number; discount: number; net: number; average: number; varies: boolean; nights: { date: string; price: number; season?: string; weekend: boolean }[] }
type TypeQuote = { id: string; left: number; closed: string[]; minStay: number; minStayViolated: boolean; plans: PlanQuote[] }
type Quote = { types: TypeQuote[]; promo?: { code: string; percent: number }; promoError?: string }

const ETAS = ['12:00', '14:00', '15:00', '17:00', '19:00', '21:00', '23:00']

export function BookingEngine() {
  const params = useSearchParams()
  const [info, setInfo] = useState<Info | null>(null)
  const [checkIn, setIn] = useState(params.get('in') ?? '')
  const [checkOut, setOut] = useState(params.get('out') ?? '')
  const [adults, setAdults] = useState(Number(params.get('adults')) || 2)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState<'rooms' | 'details' | 'pay' | 'done'>('rooms')
  const [pick, setPick] = useState<{ typeId: string; planId: string } | null>(null)
  const [g, setG] = useState({ firstName: '', lastName: '', email: '', phone: '', eta: '15:00', requests: '', marketing: true })
  const [extras, setExtras] = useState<string[]>([])
  const [promoInput, setPromoInput] = useState('')
  const [promo, setPromo] = useState('')
  const [tried, setTried] = useState(false)
  const [pay, setPay] = useState<'full' | 'deposit' | 'reserve'>('full')
  const [paying, setPaying] = useState<false | 'starting' | 'popup' | 'confirming'>(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [result, setResult] = useState<{ code: string; total: number; paid: number } | null>(null)
  const [reserved, setReserved] = useState<{ code: string; total: number; deposit: number; until: string; payUrl: string } | null>(null)
  const [reserving, setReserving] = useState(false)

  useEffect(() => {
    fetch('/api/public/info')
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) return setError(d.error)
        setInfo(d)
        preloadPaystack(d.checkout?.mode)
        const t = d.today && d.today > todayISO() ? d.today : todayISO()
        setIn((v) => (v && v >= t ? v : t))
        setOut((v) => (v && v > t ? v : shift(t, 2)))
      })
      .catch(() => setError('We could not load prices. Please refresh, or call us to book.'))
  }, [])

  const load = useCallback(async () => {
    if (!checkIn || !checkOut || nightsBetween(checkIn, checkOut) < 1) return
    setLoading(true)
    const r = await fetch(`/api/public/quote?in=${checkIn}&out=${checkOut}${promo ? `&promo=${encodeURIComponent(promo)}` : ''}`).then((x) => x.json()).catch(() => ({ ok: false, error: 'Network error' }))
    setLoading(false)
    if (r.ok) setQuote(r)
    else setError(r.error)
  }, [checkIn, checkOut, promo])
  useEffect(() => {
    load()
  }, [load])

  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0
  const preferType = params.get('type')
  const types = useMemo(() => {
    const list = info?.roomTypes ?? []
    return preferType ? [...list].sort((a, b) => (a.id === preferType ? -1 : b.id === preferType ? 1 : 0)) : list
  }, [info, preferType])
  const tq = (id: string) => quote?.types.find((t) => t.id === id)
  const chosen = pick && info ? { type: info.roomTypes.find((t) => t.id === pick.typeId)!, plan: tq(pick.typeId)?.plans.find((p) => p.id === pick.planId) } : null
  const extrasNet = (info?.extras ?? []).filter((e) => extras.includes(e.id)).reduce((s, e) => s + e.price, 0)
  const totals = chosen?.plan && info ? withTaxes(chosen.plan.net + extrasNet, info.taxes) : null
  const deposit = chosen?.plan && info ? withTaxes(chosen.plan.average + extrasNet, info.taxes).total : 0
  const dueNow = pay === 'full' ? (totals?.total ?? 0) : pay === 'deposit' ? deposit : 0
  // Shown before the guest commits; the server sets the real deadline when the room is held.
  const holdUntil = info && checkIn && info.checkout?.mode !== 'off' ? holdDeadline(Date.now(), checkIn, info.hotel.checkInTime) : null

  useEffect(() => {
    if (pay === 'reserve' && !holdUntil) setPay('full')
  }, [pay, holdUntil])

  const errs = {
    firstName: !g.firstName.trim(),
    lastName: !g.lastName.trim(),
    email: !/^\S+@\S+\.\S+$/.test(g.email),
    phone: g.phone.replace(/\D/g, '').length < 10,
  }
  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  const book = async () => {
    if (!pick || !chosen?.plan || paying) return
    setPaying('starting')
    setError(undefined)
    setNotice(undefined)
    const start = await postJSON<CheckoutStart>('/api/public/book', {
      guest: { firstName: g.firstName.trim(), lastName: g.lastName.trim(), email: g.email.trim(), phone: g.phone.trim(), marketing: g.marketing },
      typeId: pick.typeId,
      checkIn,
      checkOut,
      adults,
      children: 0,
      ratePlan: pick.planId,
      eta: g.eta,
      notes: g.requests || undefined,
      promoCode: quote?.promo?.code,
      extras,
      pay,
    })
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
      await abandonPayment(start.reference)
      setPaying(false)
      return setNotice('Payment cancelled. You have not been charged, and you can try again whenever you are ready.')
    }
    setPaying('confirming')
    const o = await confirmPayment(start.reference)
    setPaying(false)
    if (o.status === 'done' && o.result) {
      setResult({ code: String(o.result.code), total: Number(o.result.total), paid: Number(o.result.paid) })
      setStep('done')
      top()
      return
    }
    if (o.status === 'unpaid') return setError('Paystack has not confirmed your payment yet. If you were charged, your booking will be confirmed by email shortly. Otherwise, please try again.')
    if (o.status === 'processing') return setError(`Your payment is still being confirmed. Your booking will be emailed to ${g.email} as soon as it is. Please don't pay again. Reference: ${start.reference}`)
    setError(o.error ?? 'We could not complete your booking. Please call the hotel.')
    load()
  }

  const reserve = async () => {
    if (!pick || !chosen?.plan || reserving || paying) return
    setReserving(true)
    setError(undefined)
    setNotice(undefined)
    const r = await postJSON<{ ok: true; code: string; total: number; deposit: number; until: string; payUrl: string } | { ok: false; error: string }>('/api/public/reserve', {
      guest: { firstName: g.firstName.trim(), lastName: g.lastName.trim(), email: g.email.trim(), phone: g.phone.trim(), marketing: g.marketing },
      typeId: pick.typeId,
      checkIn,
      checkOut,
      adults,
      children: 0,
      ratePlan: pick.planId,
      eta: g.eta,
      notes: g.requests || undefined,
      promoCode: quote?.promo?.code,
      extras,
    })
    setReserving(false)
    if (!r.ok) {
      setError(r.error)
      load()
      return
    }
    setReserved({ code: r.code, total: r.total, deposit: r.deposit, until: r.until, payUrl: r.payUrl })
    setStep('done')
    top()
  }

  if (!info)
    return (
      error ? (
        <div className="flex min-h-[60vh] items-center justify-center px-5 pt-24"><Callout tone="danger">{error}</Callout></div>
      ) : (
        <SiteLoader messages={['Checking live availability', 'Finding your best rate', 'Preparing your rooms']} />
      )
    )
  const hotel = info.hotel
  const plansFor = (id: string) => tq(id)?.plans ?? []

  return (
    <div className="pt-18">
      {step !== 'done' && (
        <section className="relative isolate overflow-hidden bg-noir text-cream">
          <svg className="absolute inset-0 -z-10 size-full text-gold/[0.08]" preserveAspectRatio="none" viewBox="0 0 1200 300" aria-hidden>
            {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 ${40 + i * 22} C 300 ${10 + i * 22}, 600 ${70 + i * 22}, 1200 ${30 + i * 22}`} fill="none" stroke="currentColor" />)}
          </svg>
          <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
            <div className="eyebrow text-gold">{hotel.tagline}</div>
            <h1 className="mt-3 font-display text-[36px] leading-tight font-medium sm:text-[48px]">Book direct and get our best rate, guaranteed.</h1>
            <div className="grid-cols-1 mt-8 grid overflow-hidden rounded-2xl border border-cream/10 bg-surface text-ink sm:grid-cols-4">
              <label className="flex flex-col px-5 py-3">
                <span className="eyebrow text-[10px] text-ink-3">Check-in</span>
                <input type="date" min={info.today > todayISO() ? info.today : todayISO()} value={checkIn} onChange={(e) => { setIn(e.target.value); if (checkOut <= e.target.value) setOut(shift(e.target.value, 1)); setStep('rooms') }} className="mt-1 bg-transparent text-[15px] font-medium outline-none dark:[color-scheme:dark]" />
              </label>
              <label className="flex flex-col border-t border-line px-5 py-3 sm:border-t-0 sm:border-l">
                <span className="eyebrow text-[10px] text-ink-3">Check-out</span>
                <input type="date" min={checkIn ? shift(checkIn, 1) : undefined} value={checkOut} onChange={(e) => { setOut(e.target.value); setStep('rooms') }} className="mt-1 bg-transparent text-[15px] font-medium outline-none dark:[color-scheme:dark]" />
              </label>
              <label className="flex flex-col border-t border-line px-5 py-3 sm:border-t-0 sm:border-l">
                <span className="eyebrow text-[10px] text-ink-3">Guests</span>
                <select value={adults} onChange={(e) => setAdults(Number(e.target.value))} className="mt-1 bg-surface text-[15px] font-medium outline-none">
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{plural(n, 'adult')}</option>)}
                </select>
              </label>
              <div className="flex flex-col justify-center border-t border-line bg-gold-soft px-5 py-3 sm:border-t-0 sm:border-l">
                <span className="eyebrow text-[10px] text-gold-ink">Your stay</span>
                <span className="mt-1 text-[15px] font-semibold">{nights > 0 ? plural(nights, 'night') : 'Choose dates'}</span>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        {step === 'rooms' && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-[34px] leading-tight">Choose your room</h2>
                <p className="mt-1 text-[14px] text-ink-2">{nights > 0 ? `${fmtDate(checkIn, 'EEE d MMM')} – ${fmtDate(checkOut, 'EEE d MMM')} · prices per night, before tax` : 'Choose your dates above'}</p>
              </div>
              {loading && <Spinner className="text-gold" />}
            </div>
            {quote?.promo && <Callout tone="ok" className="mt-5">{quote.promo.code} applied: {quote.promo.percent}% off the room rate.</Callout>}
            <div className="mt-8 space-y-6">
              {types.map((t, i) => {
                const q = tq(t.id)
                const tooMany = adults > t.capacity
                const unbookable = !q || q.left < 1 || tooMany || q.closed.length > 0 || q.minStayViolated
                return (
                  <article key={t.id} className={cn('grid overflow-hidden rounded-[22px] border border-line bg-surface md:grid-cols-[320px_1fr]', unbookable && 'opacity-60')}>
                    <div className="relative aspect-[16/10] md:aspect-auto md:min-h-full">
                      <Image src={t.image} alt={t.name} fill loading={i === 0 ? 'eager' : undefined} sizes="(min-width: 768px) 320px, 100vw" className="object-cover" />
                    </div>
                    <div className="p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-[28px] leading-tight">{t.name}</h3>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                            <span className="flex items-center gap-1"><Maximize2 className="size-3.5" />{t.size} m²</span>
                            <span className="flex items-center gap-1"><BedDouble className="size-3.5" />{t.bed}</span>
                            <span className="flex items-center gap-1"><Users className="size-3.5" />Up to {t.capacity}</span>
                            <span className="flex items-center gap-1"><Mountain className="size-3.5" />{t.view}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {q && q.left > 0 && q.left <= 3 && !unbookable && <span className="rounded-full bg-danger-soft px-2.5 py-1 text-[11px] font-semibold text-danger">Only {q.left} left</span>}
                          {q && q.left < 1 && <span className="rounded-full bg-sunken px-2.5 py-1 text-[11px] font-semibold text-ink-2">Sold out for these dates</span>}
                          {tooMany && <span className="rounded-full bg-sunken px-2.5 py-1 text-[11px] font-semibold text-ink-2">Not suitable for {adults} guests</span>}
                          {q && q.closed.length > 0 && <span className="rounded-full bg-sunken px-2.5 py-1 text-[11px] font-semibold text-ink-2">Not available on {q.closed.map((d) => fmtDate(d)).join(', ')}</span>}
                          {q?.minStayViolated && <span className="rounded-full bg-warn-soft px-2.5 py-1 text-[11px] font-semibold text-warn">Minimum {q.minStay} nights from {fmtDate(checkIn)}</span>}
                        </div>
                      </div>
                      <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{t.description}</p>
                      <p className="mt-2 text-xs text-ink-3">{t.amenities.join(' · ')}</p>
                      <div className="mt-5 divide-y divide-line rounded-xl border border-line">
                        {plansFor(t.id).map((p) => {
                          const planMin = p.minNights && nights < p.minNights
                          const disabled = unbookable || nights < 1 || !!planMin
                          return (
                            <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold">{p.name}</div>
                                <div className="text-xs text-ink-3">{p.description} {planMin ? `Needs ${p.minNights}+ nights.` : `Free cancellation until ${info.cancellation.freeHours} hours before arrival.`}</div>
                              </div>
                              <div className="flex items-center gap-4">
                                <div className="text-right">
                                  <div className="num text-[18px] font-semibold">{p.varies && <span className="mr-1 text-xs font-normal text-ink-3">avg</span>}{naira(p.average || t.rate)}</div>
                                  <div className="text-[11px] text-ink-3">{naira(withTaxes(p.net, info.taxes).total)} total incl. taxes</div>
                                </div>
                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => { setPick({ typeId: t.id, planId: p.id }); setStep('details'); top() }}
                                  className="h-10 rounded-full bg-gold px-5 text-[13px] font-semibold text-on-gold hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  Select
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}

        {(step === 'details' || step === 'pay') && chosen?.plan && totals && (
          <div className="grid-cols-1 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              {step === 'details' ? (
                <>
                  <button type="button" onClick={() => setStep('rooms')} className="inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink"><ArrowLeft className="size-4" />Change room</button>
                  <h2 className="mt-4 font-display text-[32px]">Your details</h2>
                  <div className="grid-cols-1 mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="First name" error={tried && errs.firstName ? 'Required' : undefined}><Input autoComplete="given-name" value={g.firstName} onChange={(e) => setG({ ...g, firstName: e.target.value })} className="h-11" /></Field>
                    <Field label="Last name" error={tried && errs.lastName ? 'Required' : undefined}><Input autoComplete="family-name" value={g.lastName} onChange={(e) => setG({ ...g, lastName: e.target.value })} className="h-11" /></Field>
                    <Field label="Email" hint="Your confirmation is sent here" error={tried && errs.email ? 'Enter a valid email' : undefined}><Input type="email" autoComplete="email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} className="h-11" /></Field>
                    <Field label="Phone" hint="Only used if we need to reach you about your stay" error={tried && errs.phone ? 'Enter a valid phone number' : undefined}><Input type="tel" autoComplete="tel" value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} className="h-11" placeholder="+234 …" /></Field>
                    <Field label="Estimated arrival"><Select value={g.eta} onChange={(e) => setG({ ...g, eta: e.target.value })} className="h-11">{ETAS.map((t) => <option key={t}>{t}</option>)}</Select></Field>
                  </div>
                  <Field label="Special requests" className="mt-4"><Textarea rows={3} value={g.requests} onChange={(e) => setG({ ...g, requests: e.target.value })} placeholder="e.g. high floor, cot for a baby, celebrating an anniversary" /></Field>
                  <h3 className="mt-8 text-[15px] font-semibold">Add to your stay</h3>
                  <div className="mt-3 space-y-2">
                    {info.extras.map((e) => (
                      <label key={e.id} className={cn('flex cursor-pointer items-center justify-between gap-4 rounded-xl border p-4', extras.includes(e.id) ? 'border-gold bg-gold-soft/50' : 'border-line bg-surface')}>
                        <span className="flex items-start gap-3">
                          <input type="checkbox" className="mt-1 size-4 accent-[var(--gold)]" checked={extras.includes(e.id)} onChange={(x) => setExtras(x.target.checked ? [...extras, e.id] : extras.filter((y) => y !== e.id))} />
                          <span><span className="block text-[14px] font-medium">{e.label}</span><span className="block text-xs text-ink-3">{e.note}</span></span>
                        </span>
                        <span className="num text-[14px] font-medium">{naira(e.price)}</span>
                      </label>
                    ))}
                  </div>
                  <h3 className="mt-8 text-[15px] font-semibold">Promo code</h3>
                  <div className="mt-3 flex max-w-sm gap-2">
                    <Input value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} placeholder="e.g. DIRECT10" className="h-11 font-mono" />
                    <button type="button" onClick={() => setPromo(promoInput.trim())} className="h-11 rounded-lg border border-line-strong px-4 text-[13px] font-semibold hover:bg-sunken">Apply</button>
                  </div>
                  {promo && quote?.promoError && <p className="mt-2 text-xs text-danger">{quote.promoError}</p>}
                  {quote?.promo && <p className="mt-2 text-xs text-ok">{quote.promo.code} applied: {quote.promo.percent}% off the room rate.</p>}
                  <Checkbox className="mt-8" checked={g.marketing} onChange={(v) => setG({ ...g, marketing: v })} label={`Send me occasional offers from ${hotel.name}. You can unsubscribe at any time. We handle your data in line with the NDPA.`} />
                  <button
                    type="button"
                    onClick={() => { setTried(true); if (!Object.values(errs).some(Boolean)) { setStep('pay'); top() } }}
                    className="mt-8 inline-flex h-12 items-center rounded-full bg-gold px-8 text-[14px] font-semibold text-on-gold hover:bg-gold-hover"
                  >
                    Continue to payment
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setStep('details')} className="inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink"><ArrowLeft className="size-4" />Back to your details</button>
                  <h2 className="mt-4 font-display text-[32px]">How would you like to pay?</h2>
                  <div className="grid-cols-1 mt-5 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Payment option">
                    {([
                      ['full', 'Pay in full now', totals.total, 'Nothing to pay at the hotel'],
                      ['deposit', 'Pay first night now', deposit, `Balance of ${naira(totals.total - deposit)} at check-in`],
                      ['reserve', 'Reserve now, pay later', 0, holdUntil ? `Held free until ${fmtDeadline(holdUntil)}` : info.checkout?.mode === 'off' ? 'Not available right now' : 'Not available: arrival is too soon'],
                    ] as const).map(([v, label, amt, note]) => {
                      const off = v === 'reserve' && !holdUntil
                      return (
                        <button key={v} type="button" role="radio" aria-checked={pay === v} disabled={off || !!paying || reserving} onClick={() => { setPay(v); setError(undefined); setNotice(undefined) }} className={cn('rounded-xl border p-5 text-left disabled:cursor-not-allowed disabled:opacity-50', pay === v ? 'border-gold bg-gold-soft/50 ring-2 ring-gold/30' : 'border-line bg-surface')}>
                          <div className="text-[14px] font-semibold">{label}</div>
                          <div className="num mt-1 font-display text-[26px]">{naira(amt)}{v === 'reserve' && <span className="ml-1 font-sans text-xs font-normal text-ink-3">today</span>}</div>
                          <div className="text-xs text-ink-3">{note}</div>
                        </button>
                      )
                    })}
                  </div>
                  {pay === 'reserve' && holdUntil ? (
                    <ReservePanel until={holdUntil} total={totals.total} deposit={deposit} email={g.email} busy={reserving} error={error} onReserve={reserve} />
                  ) : (
                    <PayPanel mode={info.checkout?.mode ?? 'simulated'} amount={dueNow} paying={paying} error={error} notice={notice} onPay={book} />
                  )}
                </>
              )}
            </div>
            <aside className="h-fit overflow-hidden rounded-[22px] border border-line bg-surface lg:sticky lg:top-24">
              <div className="relative aspect-video"><Image src={chosen.type.image} alt={chosen.type.name} fill sizes="360px" className="object-cover" /></div>
              <div className="p-5">
                <h3 className="font-display text-[26px] leading-tight">{chosen.type.name}</h3>
                <p className="text-[13px] text-ink-2">{chosen.plan.name} · {plural(adults, 'adult')}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 border-y border-line py-4 text-[13px]">
                  <div><div className="text-xs text-ink-3">Check-in</div><div className="font-medium">{fmtDate(checkIn, 'EEE d MMM')}</div><div className="text-xs text-ink-3">from {hotel.checkInTime}</div></div>
                  <div><div className="text-xs text-ink-3">Check-out</div><div className="font-medium">{fmtDate(checkOut, 'EEE d MMM')}</div><div className="text-xs text-ink-3">by {hotel.checkOutTime}</div></div>
                </div>
                <dl className="mt-4 space-y-1.5 text-[13px]">
                  <div className="flex justify-between"><dt className="text-ink-2">{chosen.plan.varies ? `Room, ${plural(nights, 'night')}` : `${naira(chosen.plan.average + (chosen.plan.discount ? Math.round(chosen.plan.discount / nights) : 0))} × ${plural(nights, 'night')}`}</dt><dd className="num">{naira(chosen.plan.gross)}</dd></div>
                  {chosen.plan.varies && <div className="space-y-0.5 border-l-2 border-line pl-2.5 text-xs text-ink-3">{chosen.plan.nights.map((n) => <div key={n.date} className="flex justify-between"><span>{fmtDate(n.date, 'EEE d MMM')}{n.season ? ` · ${n.season}` : n.weekend ? ' · weekend' : ''}</span><span className="num">{naira(n.price)}</span></div>)}</div>}
                  {quote?.promo && chosen.plan.discount > 0 && <div className="flex justify-between text-ok"><dt>{quote.promo.code} · {quote.promo.percent}% off</dt><dd className="num">{naira(-chosen.plan.discount)}</dd></div>}
                  {info.extras.filter((e) => extras.includes(e.id)).map((e) => <div key={e.id} className="flex justify-between"><dt className="text-ink-2">{e.label}</dt><dd className="num">{naira(e.price)}</dd></div>)}
                  <div className="flex justify-between"><dt className="text-ink-2">Service charge {Math.round(info.taxes.serviceRate * 100)}%</dt><dd className="num">{naira(totals.service)}</dd></div>
                  <div className="flex justify-between"><dt className="text-ink-2">VAT {(info.taxes.vatRate * 100).toFixed(1).replace(/\.0$/, '')}%</dt><dd className="num">{naira(totals.vat)}</dd></div>
                  <div className="flex justify-between border-t border-line pt-2 text-[15px] font-semibold"><dt>Total</dt><dd className="num">{naira(totals.total)}</dd></div>
                </dl>
              </div>
            </aside>
          </div>
        )}

        {step === 'done' && reserved && chosen && (
          <div className="mx-auto max-w-2xl pt-10">
            <div className="text-center">
              <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-gold-soft text-gold-ink"><BookmarkCheck className="size-8" /></span>
              <h1 className="mt-6 font-display text-[44px] leading-tight">Your room is reserved, {g.firstName}.</h1>
              <p className="mt-3 text-[15px] text-ink-2">Reservation <span className="font-semibold text-ink">{reserved.code}</span>. We&apos;ve emailed the details and a secure payment link to {g.email}.</p>
            </div>
            <HoldBanner until={reserved.until} className="mt-8 text-left" />
            <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line text-left sm:grid-cols-3">
              {[['Room', chosen.type.name], ['Dates', `${fmtDate(checkIn, 'd MMM')} – ${fmtDate(checkOut, 'd MMM')}`], ['Guests', plural(adults, 'adult')], ['Stay total', naira(reserved.total)], ['Minimum to secure', naira(reserved.deposit)], ['Paid so far', naira(0)]].map(([k, v]) => (
                <div key={k} className="bg-surface px-5 py-4"><div className="text-xs text-ink-3">{k}</div><div className="mt-1 text-[14px] font-medium">{v}</div></div>
              ))}
            </div>
            <ol className="mt-6 space-y-2 rounded-2xl border border-line bg-surface p-5 text-[13.5px] text-ink-2">
              <li><span className="font-semibold text-ink">1. Pay before the deadline</span>, in full or just the first night ({naira(reserved.deposit)}), using the button below, the link in your email, or Manage booking.</li>
              <li><span className="font-semibold text-ink">2. Your booking is confirmed</span> the moment payment arrives, and we email your confirmation.</li>
              <li><span className="font-semibold text-ink">3. Not paid in time?</span> The reservation is cancelled automatically at no cost, and the room is released.</li>
            </ol>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href={reserved.payUrl} className="inline-flex h-12 items-center gap-2 rounded-full bg-gold px-6 text-[14px] font-semibold text-on-gold hover:bg-gold-hover"><CreditCard className="size-4" />Complete payment now</a>
              <Link href={`/manage?ref=${reserved.code}`} className="inline-flex h-12 items-center rounded-full border border-line-strong px-6 text-[14px] font-semibold hover:bg-sunken">Manage reservation</Link>
            </div>
          </div>
        )}

        {step === 'done' && result && chosen && (
          <div className="mx-auto max-w-2xl pt-10 text-center">
            <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-ok-soft text-ok"><CheckCircle2 className="size-8" /></span>
            <h1 className="mt-6 font-display text-[44px] leading-tight">You&apos;re booked, {g.firstName}.</h1>
            <p className="mt-3 text-[15px] text-ink-2">Booking reference <span className="font-semibold text-ink">{result.code}</span>. We&apos;ve sent your confirmation to {g.email}.</p>
            <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line text-left sm:grid-cols-3">
              {[['Room', chosen.type.name], ['Dates', `${fmtDate(checkIn, 'd MMM')} – ${fmtDate(checkOut, 'd MMM')}`], ['Guests', plural(adults, 'adult')], ['Paid now', naira(result.paid)], ['Due at hotel', naira(Math.max(0, result.total - result.paid))], ['Arrival', `from ${hotel.checkInTime}`]].map(([k, v]) => (
                <div key={k} className="bg-surface px-5 py-4"><div className="text-xs text-ink-3">{k}</div><div className="mt-1 text-[14px] font-medium">{v}</div></div>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href={`/manage?ref=${result.code}`} className="inline-flex h-12 items-center gap-2 rounded-full bg-gold px-6 text-[14px] font-semibold text-on-gold hover:bg-gold-hover"><Check className="size-4" />Manage booking & check in online</Link>
              <button type="button" onClick={() => { setStep('rooms'); setPick(null); setResult(null); setExtras([]); setTried(false) }} className="inline-flex h-12 items-center rounded-full border border-line-strong px-6 text-[14px] font-semibold hover:bg-sunken">Make another booking</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ReservePanel({ until, total, deposit, email, busy, error, onReserve }: { until: Date; total: number; deposit: number; email: string; busy: boolean; error?: string; onReserve: () => void }) {
  return (
    <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line bg-sunken px-5 py-3 text-[13px] font-semibold"><BookmarkCheck className="size-4 text-gold-ink" />Reserve now, pay later</div>
      <div className="p-5">
        <div className="rounded-xl border border-gold-line bg-gold-soft px-4 py-3">
          <div className="text-xs text-gold-ink">Your room is held free until</div>
          <div className="mt-0.5 text-[17px] font-semibold">{fmtDeadline(until)}</div>
        </div>
        <ul className="mt-4 space-y-2 text-[13.5px] leading-relaxed text-ink-2">
          <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" />Nothing is charged today. We hold this room for you for up to {HOLD_HOURS} hours{until.getTime() < Date.now() + HOLD_HOURS * 3_600_000 - 60_000 ? ', until your arrival' : ''}.</li>
          <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" />Pay any time before the deadline: in full ({naira(total)}) or just the first night ({naira(deposit)}). We email a secure payment link to {email || 'you'}.</li>
          <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" />Your booking is confirmed the moment your payment arrives.</li>
          <li className="flex gap-2"><span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-warn">!</span><span><span className="font-semibold text-ink">If we haven&apos;t received payment by the deadline, the reservation is cancelled automatically</span> and the room goes back on sale. There is no fee.</span></li>
        </ul>
        {error && <Callout tone="danger" className="mt-4">{error}</Callout>}
        <button type="button" disabled={busy} onClick={onReserve} aria-busy={busy} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[15px] font-semibold text-canvas hover:opacity-90 disabled:opacity-70">
          {busy ? <><Spinner />Reserving your room…</> : <><BookmarkCheck className="size-4" />Reserve without paying</>}
        </button>
        <p className="mt-3 text-xs text-ink-3">Prices are locked for this reservation. You can cancel it free of charge from Manage booking at any time.</p>
      </div>
    </div>
  )
}

const PAY_LABEL = { starting: 'Preparing secure checkout…', popup: 'Waiting for Paystack…', confirming: 'Confirming your payment…' } as const

function PayPanel({ mode, amount, paying, error, notice, onPay }: { mode: PayMode; amount: number; paying: false | keyof typeof PAY_LABEL; error?: string; notice?: string; onPay: () => void }) {
  return (
    <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line bg-sunken px-5 py-3 text-[13px] font-semibold">
        <span className="flex items-center gap-2"><Lock className="size-4 text-ok" />Secure payment · Paystack</span>
        {mode === 'test' && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[10px] font-bold tracking-wide text-warn uppercase">Test mode</span>}
        {mode === 'simulated' && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[10px] font-bold tracking-wide text-warn uppercase">Demo</span>}
      </div>
      <div className="p-5">
        <p className="text-[13.5px] leading-relaxed text-ink-2">Pay by card, bank transfer, USSD or bank app in Paystack&apos;s secure window. We never see or store your card details.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {['Card', 'Bank transfer', 'USSD', 'Bank app'].map((m) => <span key={m} className="rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-ink-2">{m}</span>)}
        </div>
        {mode === 'test' && (
          <Callout tone="warn" className="mt-4">
            Test mode: no real money moves. Use Paystack&apos;s test card <span className="num font-semibold">4084 0840 8408 4081</span> with any future expiry and CVV <span className="num font-semibold">408</span>.
          </Callout>
        )}
        {mode === 'simulated' && <Callout tone="warn" className="mt-4">Demo mode: Paystack keys are not set, so the payment is simulated and no money moves.</Callout>}
        {mode === 'off' && <Callout tone="danger" className="mt-4">Online payment is not available right now. Please call the hotel to book.</Callout>}
        {notice && <Callout tone="gold" className="mt-4">{notice}</Callout>}
        {error && <Callout tone="danger" className="mt-4">{error}</Callout>}
        <button type="button" disabled={!!paying || mode === 'off'} onClick={onPay} aria-busy={!!paying} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold text-[15px] font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-70">
          {paying ? <><Spinner />{PAY_LABEL[paying]}</> : <><Lock className="size-4" />Pay {naira(amount)} securely</>}
        </button>
        <p className="mt-3 text-xs text-ink-3">Your room is confirmed the moment Paystack confirms your payment. If the room sells out while you pay, you get a full automatic refund.</p>
      </div>
    </div>
  )
}
