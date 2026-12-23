'use client'

import { useState } from 'react'
import { MoonStar } from 'lucide-react'
import { Button, Callout, Checkbox } from '@/components/ui'
import { useCan, useLookups, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { businessDateAt, fmtDateTime, fmtDate, nightsBetween, shift } from '@/lib/dates'
import { naira, plural } from '@/lib/format'

export function DayClose({ target }: { target: string }) {
  const day = useToday()
  const next = shift(day, 1)
  const user = useUser()!
  const can = useCan()
  const authorised = user.role === 'manager' || (user.role === 'frontdesk' && (can('/staff/front-desk') || can('/staff/dashboard')))
  const look = useLookups()
  const reservations = useHotel(s => s.reservations)
  const run = useHotel(s => s.run)
  const sync = useHotel(s => s.sync)
  const signOut = useHotel(s => s.signOut)
  const online = useHotel(s => s.online)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const charges = !authorised ? [] : reservations.filter(r => r.status === 'checked_in' && r.checkIn <= day && r.checkOut > day && !r.postedNights.includes(day))
  const arrivals = !authorised ? [] : reservations.filter(r => r.status === 'confirmed' && r.checkIn <= day)
  const close = async () => {
    setBusy(true)
    const result = await run<{ next: string }>('system.nightAudit', { businessDate: day })
    if (result.ok) toast.success('Night audit complete', fmtDate(day, 'EEE d MMM yyyy') + ' closed.')
    else {
      setError(result.error)
      await sync()
    }
    setBusy(false)
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-frame p-4">
      <section className="w-full max-w-xl overflow-hidden rounded-2xl bg-surface shadow-sheet">
        <header className="bg-noir p-6 text-cream">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-gold"><MoonStar className="size-4" /> Night audit · 5:00 a.m. Lagos time</div>
          <h1 className="mt-3 font-display text-3xl">Close {fmtDate(day, 'EEEE d MMM yyyy')}</h1>
          <p className="mt-2 text-sm">The new business day starts for everyone once the previous day is closed.</p>
        </header>
        <div className="space-y-4 p-6 text-sm text-ink">
          {day < shift(target, -1) && <Callout tone="warn">{plural(nightsBetween(day, target), 'day')} awaiting closeout. Review each date in order.</Callout>}
          {authorised ? <>
            <div className="rounded-xl bg-sunken p-4">
              <div className="flex justify-between gap-4"><span>Room charges to post ({charges.length})</span><strong>{naira(charges.reduce((sum, r) => sum + r.rate, 0))} net</strong></div>
              <div className="mt-3 flex justify-between"><span>Arrivals to mark as no-shows</span><strong>{arrivals.length}</strong></div>
              {!!arrivals.length && <ul className="mt-2 max-h-36 overflow-auto text-xs text-ink-2">{arrivals.map(r => <li key={r.id}>{r.code} · {look.guestName(r.guestId)}</li>)}</ul>}
            </div>
            <p>This locks the daily figures, releases no-shows and creates stay-over cleaning tasks for {fmtDate(next, 'EEE d MMM')}.</p>
            <Checkbox checked={confirmed} onChange={setConfirmed} label="I’ve reviewed the charges and outstanding arrivals." />
            {error && <p role="alert" className="text-danger">{error}</p>}
            <Button variant="primary" className="w-full" loading={busy} disabled={!confirmed || !online || busy} onClick={close}>
              Close day and {next === target ? 'start' : 'review'} {fmtDate(next, 'd MMM yyyy')}
            </Button>
          </> : <p>Ask management or front desk to complete Night Audit. Your workspace will open automatically when the closeout is complete.</p>}
          {!online && <p role="alert">Reconnect to complete the audit or check the business date.</p>}
          <OfflineReview target={target} />
          <div className="flex justify-between"><Button disabled={busy} onClick={() => sync()}>Refresh</Button><Button disabled={busy} onClick={() => signOut()}>Sign out</Button></div>
        </div>
      </section>
    </main>
  )
}

/** Never silently post an old device's offline sales or room changes into a new day. */
export function OfflineReview({ target }: { target: string }) {
  const queue = useHotel(s => s.queue)
  const acknowledge = useHotel(s => s.acknowledgeOffline)
  const old = queue.filter(item => (item.businessDate ?? businessDateAt(new Date(item.at))) < target)
  if (!old.length) return null
  return (
    <details className="rounded-lg bg-warn-soft p-3 text-sm text-ink">
      <summary className="cursor-pointer">{plural(old.length, 'offline update')} from an earlier day need review</summary>
      <p className="my-2">These updates will not post to the new day. Reconcile them with management before marking them reviewed.</p>
      {old.map(item => (
        <div key={item.id} className="border-t border-line py-2">
          <strong>{item.type} · {fmtDateTime(new Date(item.at).toISOString())}</strong>
          <pre className="my-2 max-h-40 overflow-auto text-xs whitespace-pre-wrap break-all">{JSON.stringify(item.payload, (_, v) => typeof v === 'string' && v.startsWith('data:') ? '[photo]' : v, 2)}</pre>
          <Button size="sm" onClick={() => {
            if (window.confirm('Remove this local copy after reconciling it with management?')) acknowledge(item.id)
          }}>Mark reviewed</Button>
        </div>
      ))}
    </details>
  )
}
