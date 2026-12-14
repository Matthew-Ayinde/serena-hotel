'use client'

import { CalendarClock, Link2, Mail, Phone, Receipt, Send, UserX } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Modal } from '@/components/modal'
import { Button, Field, Input, KeyValue, Select, Textarea } from '@/components/ui'
import { fmtDate, fmtDateTime, nightsBetween } from '@/lib/dates'
import { maskId, naira, plural } from '@/lib/format'
import { fmtDeadline, holdActive, timeLeft } from '@/lib/holds'
import { stayQuote } from '@/lib/pricing'
import { useFolio, useLookups, useTaxes, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { CheckInModal } from './check-in'
import { BlacklistMark, ResStatusBadge, SourceLabel, VipMark } from './status'

export function ReservationDrawer({ resId, onClose }: { resId: string | null; onClose: () => void }) {
  if (!resId) return null
  return <Drawer resId={resId} onClose={onClose} />
}

function Drawer({ resId, onClose }: { resId: string; onClose: () => void }) {
  const res = useHotel((s) => s.reservations.find((r) => r.id === resId))
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const today = useToday()
  const taxes = useTaxes()
  const { totals, payments } = useFolio(resId)
  const [checkIn, setCheckIn] = useState(false)
  const [cancel, setCancel] = useState(false)
  const [amend, setAmend] = useState(false)
  const [link, setLink] = useState(false)

  if (!res) return null
  const guest = look.guest(res.guestId)
  const nights = nightsBetween(res.checkIn, res.checkOut)
  const stayTotal = stayQuote(res.rate, nights, taxes).total + Math.max(0, totals.net)
  const closed = res.status === 'checked_out' || res.status === 'cancelled' || res.status === 'no_show'

  if (checkIn) return <CheckInModal resId={resId} onClose={() => setCheckIn(false)} onDone={onClose} />

  return (
    <>
      <Modal
        open={!cancel && !amend && !link}
        onClose={onClose}
        side
        title={
          <span className="flex flex-wrap items-center gap-2">
            {guest ? `${guest.firstName} ${guest.lastName}` : 'Guest'} {guest?.vip && <VipMark />} {guest?.blacklist && <BlacklistMark reason={guest.blacklist.reason} />}
          </span>
        }
        description={
          <span className="flex items-center gap-2">
            {res.code} · <ResStatusBadge status={res.status} />
            {holdActive(res) && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">{res.hold!.checkout ? 'Paying online' : 'Awaiting payment'}</span>}
          </span>
        }
        footer={
          <>
            {res.status === 'confirmed' && (
              <Button variant="ghost" className="mr-auto text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setCancel(true)}>
                Cancel booking
              </Button>
            )}
            {(res.status !== 'confirmed' || payments.length > 0) && (
              <Link href={`/staff/folio/${res.id}`}>
                <Button>
                  <Receipt className="size-4" /> Open folio
                </Button>
              </Link>
            )}
            {res.status === 'confirmed' && res.checkIn <= today && (
              <Button variant="primary" onClick={() => setCheckIn(true)}>
                Check in
              </Button>
            )}
          </>
        }
      >
        <section>
          <h3 className="mb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Stay</h3>
          <dl className="divide-y divide-line">
            <KeyValue label="Dates">
              {fmtDate(res.checkIn, 'EEE d MMM')} – {fmtDate(res.checkOut, 'EEE d MMM')} · {plural(nights, 'night')}
            </KeyValue>
            <KeyValue label="Room">{res.roomId ? `Room ${look.roomNo(res.roomId)}` : <span className="text-warn">Not assigned</span>}</KeyValue>
            <KeyValue label="Room type">{look.typeName(res.typeId)}</KeyValue>
            <KeyValue label="Rate plan">
              {look.plan(res.ratePlan)} · {naira(res.rate)}/night
            </KeyValue>
            <KeyValue label="Guests">
              {plural(res.adults, 'adult')}, {plural(res.children, 'child', 'children')}
            </KeyValue>
            <KeyValue label="Source">
              <SourceLabel source={res.source} />
              {res.agent ? ` · ${res.agent}` : ''}
            </KeyValue>
            {res.status === 'confirmed' && <KeyValue label="Expected arrival">{res.eta ?? '—'}</KeyValue>}
            {res.preCheckIn && <KeyValue label="Online check-in">Done {fmtDateTime(res.preCheckIn.at)}</KeyValue>}
            <KeyValue label="Booked">
              {fmtDateTime(res.createdAt)} by {look.actor(res.createdBy)}
            </KeyValue>
            {res.checkedInAt && <KeyValue label="Checked in">{fmtDateTime(res.checkedInAt)}</KeyValue>}
            {res.checkedOutAt && <KeyValue label="Checked out">{fmtDateTime(res.checkedOutAt)}</KeyValue>}
            {holdActive(res) && (
              <KeyValue label="Payment deadline">
                <span className="text-warn">{fmtDeadline(res.hold!.until)} · {timeLeft(res.hold!.until)} left</span>
                <span className="block text-xs text-ink-3">{res.hold!.checkout ? `The guest is paying ${naira(res.hold!.deposit)} on Paystack now. The room is held for them, and released automatically if the payment does not complete.` : `Reserved online without payment. Released automatically unless at least ${naira(res.hold!.deposit)} is paid.`}</span>
              </KeyValue>
            )}
            {res.cancelReason && <KeyValue label="Cancellation">{res.cancelReason}</KeyValue>}
            {res.promoCode && <KeyValue label="Promo">{res.promoCode}</KeyValue>}
          </dl>
          {res.notes && <div className="mt-3 rounded-lg border border-gold-line bg-gold-soft px-3 py-2 text-[13px] text-gold-ink">{res.notes}</div>}
          {res.preCheckIn?.requests && <div className="mt-2 rounded-lg border border-line bg-sunken px-3 py-2 text-[13px]">Guest requests: {res.preCheckIn.requests}</div>}
        </section>

        {guest && (
          <section className="mt-6">
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Guest</h3>
              <Link href={`/staff/guests/${guest.id}`} className="text-xs font-medium text-gold-ink hover:underline">
                Full profile
              </Link>
            </div>
            <dl className="divide-y divide-line">
              <KeyValue label="Phone">
                <a href={`tel:${guest.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <Phone className="size-3.5 text-ink-3" />
                  {guest.phone}
                </a>
              </KeyValue>
              <KeyValue label="Email">
                <span className="inline-flex items-center gap-1.5 break-all">
                  <Mail className="size-3.5 shrink-0 text-ink-3" />
                  {guest.email || '—'}
                </span>
              </KeyValue>
              <KeyValue label="Nationality">{guest.nationality}</KeyValue>
              {guest.company && <KeyValue label="Company">{guest.company}</KeyValue>}
              <KeyValue label="Previous stays">{guest.stays}</KeyValue>
              {guest.loyaltyPoints ? <KeyValue label="Loyalty points">{guest.loyaltyPoints.toLocaleString('en-NG')}</KeyValue> : null}
              {guest.idNumber && (
                <KeyValue label="ID on file">
                  {guest.idType} · {maskId(guest.idNumber)}
                </KeyValue>
              )}
            </dl>
            {guest.preferences.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {guest.preferences.map((p) => (
                  <span key={p} className="rounded-md bg-sunken px-2 py-0.5 text-xs text-ink-2 ring-1 ring-line">
                    {p}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="mt-6">
          <h3 className="mb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Billing</h3>
          <dl className="divide-y divide-line">
            {res.status === 'confirmed' ? (
              <>
                <KeyValue label="Stay total (incl. taxes)">{naira(stayTotal)}</KeyValue>
                <KeyValue label="Paid">{naira(totals.paid)}</KeyValue>
                <KeyValue label="Due on arrival">
                  <span className="font-semibold">{naira(Math.max(0, stayTotal - totals.paid))}</span>
                </KeyValue>
              </>
            ) : (
              <>
                <KeyValue label="Charges to date (incl. taxes)">{naira(totals.total)}</KeyValue>
                <KeyValue label="Paid">{naira(totals.paid)}</KeyValue>
                <KeyValue label="Balance">
                  <span className={totals.balance > 0 ? 'font-semibold text-danger' : 'font-semibold'}>{naira(totals.balance)}</span>
                </KeyValue>
              </>
            )}
          </dl>
        </section>

        {!closed && (
          <section className="mt-6 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setAmend(true)}>
              <CalendarClock className="size-3.5" /> Amend
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                const r = await run('reservation.resendConfirmation', { id: res.id })
                if (r.ok) toast.success('Confirmation sent', guest?.email)
                else toast.error('Not sent', r.error)
              }}
            >
              <Send className="size-3.5" /> Resend confirmation
            </Button>
            <Button size="sm" onClick={() => setLink(true)}>
              <Link2 className="size-3.5" /> Payment link
            </Button>
            {res.status === 'confirmed' && res.checkIn < today && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const r = await run('reservation.noShow', { id: res.id, chargeFee: totals.paid > 0 })
                  if (r.ok) {
                    toast.success('Marked as no-show', 'The room is back on sale.')
                    onClose()
                  } else toast.error('Not changed', r.error)
                }}
              >
                <UserX className="size-3.5" /> No-show
              </Button>
            )}
          </section>
        )}
      </Modal>
      {cancel && <CancelModal resId={res.id} onClose={() => setCancel(false)} onDone={onClose} />}
      {amend && <AmendModal resId={res.id} onClose={() => setAmend(false)} />}
      {link && <PaymentLinkModal resId={res.id} suggested={Math.max(0, (res.status === 'confirmed' ? stayTotal : totals.total) - totals.paid)} onClose={() => setLink(false)} />}
    </>
  )
}

const REASONS = ['Guest changed travel plans', 'Duplicate booking', 'Found cheaper rate', 'No payment received', 'Other']

function CancelModal({ resId, onClose, onDone }: { resId: string; onClose: () => void; onDone: () => void }) {
  const res = useHotel((s) => s.reservations.find((r) => r.id === resId))!
  const policy = useHotel((s) => s.settings!.cancellation)
  const checkInTime = useHotel((s) => s.settings!.hotel.checkInTime)
  const user = useUser()!
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [reason, setReason] = useState(REASONS[0]!)
  const [waive, setWaive] = useState(false)
  const [busy, setBusy] = useState(false)
  const hoursUntil = (new Date(`${res.checkIn}T${checkInTime}:00+01:00`).getTime() - Date.now()) / 3_600_000
  const fee = hoursUntil < policy.freeHours ? res.rate * policy.feeNights : 0
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Cancel ${res.code}?`}
      description={`${look.guestName(res.guestId)} · arriving ${fmtDate(res.checkIn, 'EEE d MMM')}`}
      footer={
        <>
          <Button onClick={onClose}>Keep booking</Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              const r = await run<{ fee: number }>('reservation.cancel', { id: resId, reason, waiveFee: waive })
              setBusy(false)
              if (!r.ok) return toast.error('Not cancelled', r.error)
              toast.success(`${res.code} cancelled`, r.fee > 0 ? `Late cancellation fee of ${naira(r.fee)} posted to the folio.` : 'No cancellation fee. The room is back on sale.')
              onDone()
            }}
          >
            Cancel booking
          </Button>
        </>
      }
    >
      <Field label="Reason">
        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      </Field>
      <div className="mt-4 rounded-lg border border-line bg-sunken px-3 py-2.5 text-[13px]">
        <div className="font-medium">Cancellation policy</div>
        <div className="text-ink-2">
          Free until {policy.freeHours} hours before arrival. After that, {plural(policy.feeNights, 'night')} ({naira(res.rate * policy.feeNights)}) is charged.
        </div>
        <div className={fee && !waive ? 'mt-1 font-medium text-danger' : 'mt-1 font-medium text-ok'}>{fee && !waive ? `Fee applies: ${naira(fee)}` : fee ? 'Fee waived by manager' : 'No fee applies.'}</div>
        {fee > 0 && user.role === 'manager' && (
          <label className="mt-2 flex items-center gap-2 text-xs">
            <input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} className="accent-[var(--gold)]" /> Waive the fee (manager)
          </label>
        )}
      </div>
    </Modal>
  )
}

function AmendModal({ resId, onClose }: { resId: string; onClose: () => void }) {
  const res = useHotel((s) => s.reservations.find((r) => r.id === resId))!
  const plans = useHotel((s) => s.settings!.ratePlans)
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ adults: res.adults, children: res.children, eta: res.eta ?? '', notes: res.notes ?? '', ratePlan: res.ratePlan, checkOut: res.checkOut, rate: '' })
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      title={`Amend ${res.code}`}
      description="To change the room or arrival date, drag the booking on the reservations calendar."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              const r = await run<{ message: string }>('reservation.amend', { id: resId, adults: f.adults, children: f.children, eta: f.eta || undefined, notes: f.notes, ratePlan: f.ratePlan, checkOut: f.checkOut, rate: f.rate ? Number(f.rate) : undefined })
              setBusy(false)
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Reservation updated', r.message)
              onClose()
            }}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Check-out" hint={res.status === 'checked_in' ? 'Extend or shorten the stay' : undefined}>
          <Input type="date" min={res.checkIn} value={f.checkOut} onChange={(e) => setF({ ...f, checkOut: e.target.value })} />
        </Field>
        <Field label="Rate plan">
          <Select value={f.ratePlan} onChange={(e) => setF({ ...f, ratePlan: e.target.value })}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Adults">
          <Input type="number" min={1} max={6} value={f.adults} onChange={(e) => setF({ ...f, adults: Number(e.target.value) })} />
        </Field>
        <Field label="Children">
          <Input type="number" min={0} max={6} value={f.children} onChange={(e) => setF({ ...f, children: Number(e.target.value) })} />
        </Field>
        <Field label="Expected arrival">
          <Input type="time" value={f.eta} onChange={(e) => setF({ ...f, eta: e.target.value })} />
        </Field>
        <Field label="Agreed nightly rate" hint={`Now ${naira(res.rate)}`}>
          <Input inputMode="numeric" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value.replace(/\D/g, '') })} placeholder="Leave empty to keep" />
        </Field>
      </div>
      <Field label="Notes" className="mt-3">
        <Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </Field>
    </Modal>
  )
}

export function PaymentLinkModal({ resId, suggested, onClose }: { resId: string; suggested: number; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const [amount, setAmount] = useState(String(suggested || ''))
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Send a payment link"
      description="The guest receives a secure Paystack link by email. The payment posts to the folio automatically."
      footer={
        link ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={!Number(amount)}
              onClick={async () => {
                setBusy(true)
                const r = await run<{ link: string }>('reservation.paymentLink', { id: resId, amount: Number(amount) })
                setBusy(false)
                if (!r.ok) return toast.error('Not sent', r.error)
                setLink(r.link)
                toast.success('Payment link sent')
              }}
            >
              Send link
            </Button>
          </>
        )
      }
    >
      {link ? (
        <div className="space-y-2 text-[13px]">
          <p>The link was emailed to the guest. You can also share it on WhatsApp:</p>
          <Input readOnly value={link} onFocus={(e) => e.target.select()} />
        </div>
      ) : (
        <Field label="Amount (₦)">
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </Field>
      )}
    </Modal>
  )
}
