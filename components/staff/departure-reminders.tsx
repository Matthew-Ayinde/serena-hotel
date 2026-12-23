'use client'

import { BellRing, ChevronDown, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Modal } from '@/components/modal'
import { Button, Field, Input, cn } from '@/components/ui'
import { useBalances, useCan, useHotelProfile, useLookups, useNow, useTaxes, useToday, useUser, pendingNights } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { fmtDate, shift } from '@/lib/dates'
import { checkoutClock, departureStage, pendingDepartures, type DepartureStage } from '@/lib/departures'
import { naira, plural } from '@/lib/format'
import { clock } from '@/lib/policies'
import { withTaxes } from '@/lib/pricing'
import type { Reservation } from '@/lib/types'

const headings: Record<DepartureStage, string> = {
  summary: 'Today’s departures',
  morning: 'Morning checkout reminder',
  contact: 'Contact guests to confirm checkout or extension',
  due: 'Checkout due now',
  overdue: 'Checkout overdue',
}

export function DepartureReminders() {
  const user = useUser()!
  const today = useToday()
  const can = useCan()
  const time = checkoutClock(useHotelProfile().checkOutTime)
  const reservations = useHotel(s => s.reservations)
  const offset = useHotel(s => s.clockOffset)
  const now = useNow(5000) + offset
  const balance = useBalances()
  const taxes = useTaxes()
  const look = useLookups()
  const [extending, setExtending] = useState<string>()
  const stays = pendingDepartures(reservations, today)
  const current = stays.filter(r => r.checkOut === today)
  const stage = departureStage(today, time, now)
  const late = stage === 'overdue' ? stays.length : stays.length - current.length
  const urgent = late > 0 || stage === 'due'
  const title = current.length ? headings[stage] : headings.overdue
  const key = [user.id, today, time, stage].join('|')
  const [collapsed, setCollapsed] = useState('')
  const open = collapsed !== key
  const selected = stays.find(r => r.id === extending)
  const message = stays.length ? [title, plural(stays.length, 'guest'), late ? late + ' overdue' : 'by ' + clock(time)].join(' · ') : ''

  useEffect(() => {
    if (!message) return
    const previous = document.title
    const onVisibility = () => { document.title = document.hidden ? message : previous }
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (document.title === message) document.title = previous
    }
  }, [message])

  if (!stays.length) return null
  return (
    <section aria-label="Checkout reminders" className={cn('no-print sticky top-14 z-20 border-b shadow-sm', urgent ? 'border-danger/30 bg-danger-soft text-danger' : 'border-gold-line bg-gold-soft text-gold-ink')}>
      <button type="button" aria-expanded={open} onClick={() => setCollapsed(open ? key : '')} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold sm:px-6 lg:px-8">
        {urgent ? <TriangleAlert className="size-4 shrink-0" /> : <BellRing className="size-4 shrink-0" />}
        <span role={urgent ? 'alert' : 'status'} aria-atomic="true">{message}</span>
        <ChevronDown className={cn('ml-auto size-4 shrink-0', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="max-h-[32dvh] divide-y divide-line overflow-y-auto bg-surface px-4 text-ink sm:px-6 lg:px-8">
          {stays.map(r => {
            const totals = balance(r.id)
            const net = totals.net + pendingNights(r, today).length * r.rate
            const due = withTaxes(net, taxes).total - totals.paid
            const overdue = r.checkOut < today || stage === 'overdue'
            const href = '/staff/folio/' + r.id
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <div className="font-semibold">Room {look.roomNo(r.roomId)} · {look.guestName(r.guestId)}</div>
                  <div className="text-xs text-ink-2">
                    <span className={cn(overdue && 'font-medium text-danger')}>{overdue ? 'Overdue since ' : 'Due '}{fmtDate(r.checkOut)} · {clock(time)}</span>
                    {' · '}{due > 0 ? naira(due) + ' outstanding' : due < 0 ? naira(-due) + ' credit' : 'Settled'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {can('/staff/folio') && <Link href={href + '?action=checkout'} onClick={() => setCollapsed(key)} className="rounded-lg bg-noir px-3 py-2 text-xs font-medium text-cream">Check out guest</Link>}
                  <Button size="sm" onClick={() => setExtending(r.id)}>Extend stay</Button>
                  {can('/staff/folio') && <Link href={href} onClick={() => setCollapsed(key)} className="px-1 py-2 text-xs font-medium underline">View outstanding bill</Link>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {selected && <ExtendStay key={selected.id} stay={selected} onClose={() => setExtending(undefined)} />}
    </section>
  )
}

function ExtendStay({ stay, onClose }: { stay: Reservation; onClose: () => void }) {
  const tomorrow = shift(useToday(), 1)
  const look = useLookups()
  const run = useHotel(s => s.run)
  const [date, setDate] = useState(tomorrow)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true)
    const result = await run('reservation.amend', { id: stay.id, checkOut: date, expectedCheckOut: stay.checkOut })
    setBusy(false)
    if (!result.ok) return setError(result.error)
    toast.success('Stay extended', 'Checkout moved to ' + fmtDate(date, 'EEE d MMM yyyy') + '. Review the guest’s key cards.')
    onClose()
  }
  return (
    <Modal open onClose={onClose} title="Extend stay" size="sm" description={look.guestName(stay.guestId) + ' · Room ' + look.roomNo(stay.roomId)}
      footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!date || date < tomorrow} onClick={save}>Confirm extension</Button></>}>
      <Field label="New checkout date" hint={'Current checkout ' + fmtDate(stay.checkOut, 'd MMM yyyy') + ' · ' + naira(stay.rate) + ' per night before tax'}>
        <Input type="date" min={tomorrow} value={date} onChange={e => setDate(e.target.value)} />
      </Field>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </Modal>
  )
}
