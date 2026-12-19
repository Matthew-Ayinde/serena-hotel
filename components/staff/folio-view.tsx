'use client'

import { ArrowLeft, ArrowRightLeft, Ban, BookOpenIcon, ClipboardListIcon, FileText, Gift, Info, Link2, LogOut, Mail, Percent, Plus, Printer, RotateCcw, UserRoundIcon, Wallet, X } from 'lucide-react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Monogram } from '@/components/brand'
import { Modal } from '@/components/modal'
import { CardDetails } from './card-details'
import { UsbStatus } from './usb-status'
import { Badge, Button, Callout, EmptyState, Field, Input, KeyValue, Panel, Select, Table, Td, Th, cn } from '@/components/ui'
import { fmtDate, fmtDateTime, nightsBetween } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { folioTotals, withTaxes } from '@/lib/pricing'
import type { Charge, Dept, Guest, PayMethod, Payment, Reservation, Room } from '@/lib/types'
import { useHotelProfile, useLookups, usePendingRoomCharge, useQuery, useTaxes, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { PaymentLinkModal } from './reservation-drawer'
import { ResStatusBadge, SourceLabel, VipMark } from './status'

type Bundle = { reservation: Reservation | null; guest: Guest | null; room: Room | null; charges: Charge[]; payments: Payment[] }

function useFolioData(id: string) {
  const local = useHotel((s) => s.reservations.find((r) => r.id === id))
  const allCharges = useHotel((s) => s.charges)
  const allPayments = useHotel((s) => s.payments)
  const look = useLookups()
  const remote = useQuery<Bundle>(local ? null : { type: 'folio', id })
  const taxes = useTaxes()
  return useMemo(() => {
    if (local) {
      const charges = allCharges.filter((c) => c.resId === id).sort((a, b) => a.time.localeCompare(b.time))
      const payments = allPayments.filter((p) => p.resId === id).sort((a, b) => a.time.localeCompare(b.time))
      return { loading: false, res: local, guest: look.guest(local.guestId) ?? null, room: look.room(local.roomId) ?? null, charges, payments, totals: folioTotals(charges, payments, taxes) }
    }
    const d = remote.data
    return { loading: remote.loading, res: d?.reservation ?? null, guest: d?.guest ?? null, room: d?.room ?? null, charges: d?.charges ?? [], payments: d?.payments ?? [], totals: folioTotals(d?.charges ?? [], d?.payments ?? [], taxes) }
  }, [local, allCharges, allPayments, id, look, remote.data, remote.loading, taxes])
}

export function FolioView() {
  const { id } = useParams<{ id: string }>()
  const record = useHotel((s) => s.run)
  const data = useFolioData(id)
  const user = useUser()!
  const router = useRouter()
  const taxes = useTaxes()
  const pending = usePendingRoomCharge(data.res)
  const [modal, setModal] = useState<null | 'charge' | 'pay' | 'checkout' | 'invoice' | 'discount' | 'refund' | 'link' | 'transfer'>(null)
  const [voiding, setVoiding] = useState<Charge | null>(null)
  const [moving, setMoving] = useState<Charge | null>(null)
  const [justCheckedOut, setJustCheckedOut] = useState(false)
  const look = useLookups()

  if (data.loading) return <div className="h-64 animate-pulse-soft rounded-card bg-surface" />
  const { res, guest, room, charges, payments, totals } = data
  if (!res)
    return (
      <Panel>
        <EmptyState title="Folio not found" body="This reservation doesn't exist, or you don't have access to it." action={<Button onClick={() => router.push('/staff/front-desk')}>Back to front desk</Button>} />
      </Panel>
    )

  const open = res.status === 'checked_in' || res.status === 'confirmed'
  const inHouse = res.status === 'checked_in'
  const nights = nightsBetween(res.checkIn, res.checkOut)
  const projected = inHouse ? withTaxes(totals.net + pending.amount, taxes).total - totals.paid : totals.balance
  const ledger = [...charges.map((c) => ({ kind: 'c' as const, time: c.time, c })), ...payments.map((p) => ({ kind: 'p' as const, time: p.time, p }))].sort((a, b) => a.time.localeCompare(b.time))
  const lookStaff = (id: string) => (id === 'system' ? 'Night audit' : id === 'web' ? 'Website' : (useHotel.getState().staff.find((s) => s.id === id)?.name ?? id))

  return (
    <div className="mx-auto max-w-[1300px]">
      <Link href="/staff/front-desk" className="no-print mb-3 inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink">
        <ArrowLeft className="size-3.5" /> Front desk
      </Link>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 font-display text-[30px] leading-tight font-medium">
            {guest ? `${guest.firstName} ${guest.lastName}` : 'Guest'} {guest?.vip && <VipMark />} <ResStatusBadge status={res.status} />
          </h1>
          <p className="mt-1 text-[13px] text-ink-2">
            Folio {res.code} · Room {room?.number ?? '—'} · {look.typeName(res.typeId)} · {fmtDate(res.checkIn, 'EEE d MMM')} – {fmtDate(res.checkOut, 'EEE d MMM')} ({plural(nights, 'night')})
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Button onClick={() => setModal('invoice')}>
            <FileText className="size-4" /> {res.invoiceNo ? 'Invoice' : 'Pro-forma'}
          </Button>
          {open && (
            <>
              <Button onClick={() => setModal('charge')}>
                <Plus className="size-4" /> Add charge
              </Button>
              <Button onClick={() => setModal('pay')}>
                <Wallet className="size-4" /> Take payment
              </Button>
            </>
          )}
          {inHouse && (
            <Button variant="primary" onClick={() => setModal('checkout')}>
              <LogOut className="size-4" /> Check out
            </Button>
          )}
        </div>
      </div>

      {inHouse && pending.nights.length > 0 && (
        <Callout tone="info" icon={<Info className="size-4" />} className="mb-4">
          {plural(pending.nights.length, 'room night')} ({naira(pending.amount)} before taxes) will be posted automatically at check-out.
        </Callout>
      )}

      <div className="grid-cols-1 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel icon={BookOpenIcon} title="Ledger" subtitle="Charges are shown net. Service charge and VAT are calculated on the total.">
          {ledger.length ? (
            <Table minWidth={640}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Description</Th>
                  <Th>Posted by</Th>
                  <Th align="right">Charge</Th>
                  <Th align="right">Payment</Th>
                  <Th className="w-16" />
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) =>
                  row.kind === 'c' ? (
                    <tr key={row.c.id} className={cn('group', row.c.void && 'text-ink-3')}>
                      <Td className="whitespace-nowrap text-ink-2">{fmtDate(row.c.date, 'd MMM')}</Td>
                      <Td>
                        <div className={cn(row.c.void && 'line-through')}>{row.c.desc}</div>
                        <div className="text-xs text-ink-3">
                          {row.c.dept}
                          {row.c.void && <span className="text-danger"> · Voided: {row.c.void.reason} · approved by {lookStaff(row.c.void.approvedBy)}</span>}
                        </div>
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-ink-2">{lookStaff(row.c.by)}</Td>
                      <Td align="right" className={cn(row.c.void && 'line-through', row.c.amount < 0 && 'text-ok')}>{naira(row.c.amount)}</Td>
                      <Td />
                      <Td className="no-print text-right whitespace-nowrap">
                        {!row.c.void && open && (
                          <span className="inline-flex gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                            {row.c.dept !== 'Room' && (
                              <button type="button" title="Move to another room" aria-label="Move to another room" onClick={() => setMoving(row.c)} className="rounded p-1 text-ink-3 hover:bg-sunken hover:text-ink">
                                <ArrowRightLeft className="size-3.5" />
                              </button>
                            )}
                            <button type="button" title="Void charge" aria-label="Void charge" onClick={() => setVoiding(row.c)} className="rounded p-1 text-ink-3 hover:bg-danger-soft hover:text-danger">
                              <Ban className="size-3.5" />
                            </button>
                          </span>
                        )}
                      </Td>
                    </tr>
                  ) : (
                    <tr key={row.p.id} className="bg-ok-soft/40">
                      <Td className="whitespace-nowrap text-ink-2">{fmtDate(row.p.time.slice(0, 10), 'd MMM')}</Td>
                      <Td>
                        <div>{row.p.amount < 0 ? `Refund · ${row.p.method}` : `Payment · ${row.p.method}`}</div>
                        <div className="text-xs text-ink-3">{[row.p.ref && `Ref. ${row.p.ref}`, row.p.refund?.reason, row.p.company].filter(Boolean).join(' · ')}</div>
                      </Td>
                      <Td className="text-xs whitespace-nowrap text-ink-2">{lookStaff(row.p.by)}</Td>
                      <Td />
                      <Td align="right" className={row.p.amount < 0 ? 'text-danger' : 'text-ok'}>{naira(row.p.amount)}</Td>
                      <Td />
                    </tr>
                  ),
                )}
              </tbody>
            </Table>
          ) : (
            <EmptyState title="No charges yet" body="Room charges are posted every night by the night audit. Restaurant and bar bills appear here when posted to the room." />
          )}
        </Panel>

        <div className="space-y-4">
          <Panel icon={ClipboardListIcon} title="Summary" bodyClassName="px-4 pt-2 pb-0">
            <dl className="divide-y divide-line">
              <KeyValue label="Charges (net)">{naira(totals.net)}</KeyValue>
              <KeyValue label={`Service charge ${Math.round(taxes.serviceRate * 100)}%`}>{naira(totals.service)}</KeyValue>
              {totals.levy > 0 && <KeyValue label="Levy">{naira(totals.levy)}</KeyValue>}
              <KeyValue label={`VAT ${(taxes.vatRate * 100).toFixed(1).replace(/\.0$/, '')}%`}>{naira(totals.vat)}</KeyValue>
              <KeyValue label={<span className="font-medium text-ink">Total</span>}>
                <span className="font-semibold">{naira(totals.total)}</span>
              </KeyValue>
              <KeyValue label="Payments">{naira(-totals.paid)}</KeyValue>
              {inHouse && pending.amount > 0 && <KeyValue label="Pending room charges (incl. taxes)">{naira(withTaxes(totals.net + pending.amount, taxes).total - totals.total)}</KeyValue>}
            </dl>
            <div className={cn('-mx-4 mt-2 flex items-center justify-between rounded-b-card px-4 py-3.5', projected > 0 ? 'bg-danger-soft text-danger' : 'bg-ok-soft text-ok')}>
              <span className="text-[13px] font-medium">{inHouse ? 'Due at check-out' : 'Balance'}</span>
              <span className="num text-xl font-semibold">{naira(Math.max(projected, 0))}</span>
            </div>
          </Panel>
          {projected < 0 && (
            <Callout tone="ok" action={<Button size="sm" onClick={() => setModal('refund')}><RotateCcw className="size-3.5" />Refund</Button>}>
              Credit of {naira(-projected)} to refund or carry forward.
            </Callout>
          )}
          {open && (
            <div className="no-print flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setModal('discount')}>
                <Percent className="size-3.5" /> Discount
              </Button>
              <Button size="sm" onClick={() => setModal('link')}>
                <Link2 className="size-3.5" /> Payment link
              </Button>
              {(guest?.loyaltyPoints ?? 0) > 0 && <RedeemButton guest={guest!} resId={res.id} />}
              {user.role === 'manager' && totals.paid > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setModal('refund')}>
                  <RotateCcw className="size-3.5" /> Refund
                </Button>
              )}
            </div>
          )}
          <Panel icon={UserRoundIcon} title="Guest" bodyClassName="px-4 py-2">
            <dl className="divide-y divide-line">
              <KeyValue label="Phone">{guest?.phone ?? '—'}</KeyValue>
              <KeyValue label="Email">
                <span className="break-all">{guest?.email || '—'}</span>
              </KeyValue>
              {guest?.company && <KeyValue label="Bill to">{guest.company}</KeyValue>}
              <KeyValue label="Source">
                <SourceLabel source={res.source} />
              </KeyValue>
              <KeyValue label="Rate">
                {naira(res.rate)} · {look.plan(res.ratePlan)}
              </KeyValue>
              {res.checkedInAt && <KeyValue label="Checked in">{fmtDateTime(res.checkedInAt)}</KeyValue>}
              {res.requestedCards != null && <KeyValue label="Cards requested">{res.requestedCards}</KeyValue>}
              <KeyValue label="Cards recorded (total)">{res.keyCards ?? 0}</KeyValue>
              {res.cardReturn && <KeyValue label="Card return">{res.cardReturn}</KeyValue>}
            </dl>
            {inHouse && room && (
              <div className="my-3 rounded-lg bg-sunken p-3 text-sm">
                <strong>CardLock / Room {room.number}</strong>
                <UsbStatus allowLaunch />
                <CardDetails stay={res} room={room.number} />
                <p className="my-2">Departure {fmtDate(res.checkOut)}. CardLock defaults to 12:00{guest?.vip ? ' (14:00 for approved VIP checkout)' : ''}. Confirm the agreed time before issuing.</p>
                <p className="my-2">Recorded for this room and departure: {res.cardsForCurrentStayDetails ?? 0}</p>
                {!!res.cardRevision && (
                  <p className="mb-2 font-medium">Stay details changed. Check earlier cards in CardLock. Serena cannot revoke them.</p>
                )}
                <Button size="sm" onClick={async () => {
                  if (!window.confirm('Record one card already issued in CardLock for Room ' + room.number + '?')) return
                  const result = await record('reservation.recordCard', { id: res.id, roomId: room.id, revision: res.cardRevision ?? 0, expected: res.keyCards ?? 0 })
                  if (!result.ok) return toast.error('Card not recorded', result.error)
                  toast.success('Card recorded')
                }}>Record one issued card</Button>
              </div>
            )}
            {res.signature && (
              <div className="mt-2 border-t border-line pt-3">
                <div className="text-xs text-ink-3">Registration signature</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={res.signature} alt="Guest signature" className="mt-1 h-16 rounded bg-white" />
              </div>
            )}
          </Panel>
        </div>
      </div>

      {modal === 'charge' && <AddChargeModal resId={res.id} onClose={() => setModal(null)} />}
      {modal === 'pay' && <PaymentModal res={res} guest={guest} due={Math.max(projected, 0)} onClose={() => setModal(null)} />}
      {modal === 'discount' && <DiscountModal resId={res.id} onClose={() => setModal(null)} />}
      {modal === 'refund' && <RefundModal resId={res.id} max={Math.max(-projected, 0) || totals.paid} onClose={() => setModal(null)} />}
      {modal === 'link' && <PaymentLinkModal resId={res.id} suggested={Math.max(projected, 0)} onClose={() => setModal(null)} />}
      {modal === 'checkout' && <CheckoutModal res={res} guest={guest} room={room} due={projected} pendingNights={pending.nights.length} onClose={() => setModal(null)} onPay={() => setModal('pay')} onDone={() => { setJustCheckedOut(true); setModal('invoice') }} />}
      {modal === 'invoice' && <InvoiceModal res={res} guest={guest} room={room} charges={charges} payments={payments} onClose={() => { setModal(null); if (justCheckedOut) router.push('/staff/front-desk') }} />}
      {voiding && <VoidModal charge={voiding} onClose={() => setVoiding(null)} />}
      {moving && <TransferModal charge={moving} onClose={() => setMoving(null)} />}
    </div>
  )
}

function RedeemButton({ guest, resId }: { guest: Guest; resId: string }) {
  const run = useHotel((s) => s.run)
  const perPoint = useHotel((s) => s.settings?.loyalty.nairaPerPoint ?? 100)
  const [open, setOpen] = useState(false)
  const [points, setPoints] = useState(String(guest.loyaltyPoints ?? 0))
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Gift className="size-3.5" /> Use points
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title="Redeem loyalty points"
        description={`${guest.firstName} has ${(guest.loyaltyPoints ?? 0).toLocaleString('en-NG')} points · each is worth ${naira(perPoint)}`}
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={async () => {
                const r = await run('guest.redeemPoints', { id: guest.id, resId, points: Number(points) })
                if (!r.ok) return toast.error('Not redeemed', r.error)
                toast.success('Points redeemed', `${naira(Number(points) * perPoint)} taken off the folio.`)
                setOpen(false)
              }}
            >
              Redeem {naira(Number(points) * perPoint)}
            </Button>
          </>
        }
      >
        <Field label="Points to use">
          <Input inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ''))} />
        </Field>
      </Modal>
    </>
  )
}

const CHARGE_DEPTS: Dept[] = ['Restaurant', 'Bar', 'Room service', 'Laundry', 'Minibar', 'Transport', 'Spa', 'Other']

function AddChargeModal({ resId, onClose }: { resId: string; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const fees = useHotel((s) => s.settings?.fees)
  const [dept, setDept] = useState<Dept>('Laundry')
  const [desc, setDesc] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Post a charge"
      description="Amounts are net. Service charge and VAT are added on the folio."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!Number(amount)}
            onClick={async () => {
              setBusy(true)
              const r = await run('folio.addCharge', { resId, dept, desc: desc.trim() || dept, amount: Number(amount) })
              setBusy(false)
              if (!r.ok) return toast.error('Not posted', r.error)
              toast.success('Charge posted', `${dept} · ${naira(Number(amount))}`)
              onClose()
            }}
          >
            Post charge
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Department">
          <Select value={dept} onChange={(e) => setDept(e.target.value as Dept)}>
            {CHARGE_DEPTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        </Field>
        <Field label="Description">
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={dept === 'Laundry' ? 'e.g. 3 shirts, 1 suit (express)' : 'Description'} />
        </Field>
        <Field label="Amount (₦, net)">
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} autoFocus />
        </Field>
        {fees && (
          <div className="flex flex-wrap gap-2 text-xs">
            <button type="button" className="rounded-full border border-line px-2.5 py-1 hover:bg-sunken" onClick={() => { setDept('Other'); setDesc('Late check-out'); setAmount(String(fees.lateCheckout)) }}>
              Late check-out · {naira(fees.lateCheckout)}
            </button>
            <button type="button" className="rounded-full border border-line px-2.5 py-1 hover:bg-sunken" onClick={() => { setDept('Other'); setDesc('Early check-in'); setAmount(String(fees.earlyCheckin)) }}>
              Early check-in · {naira(fees.earlyCheckin)}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function PaymentModal({ res, guest, due, onClose }: { res: Reservation; guest: Guest | null; due: number; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const methods: PayMethod[] = ['Cash', 'Card', 'Bank transfer', 'Mobile money', ...(guest?.company ? (['City ledger'] as PayMethod[]) : [])]
  const [rows, setRows] = useState<{ method: PayMethod; amount: string; ref: string }[]>([{ method: 'Card', amount: String(due || ''), ref: '' }])
  const [busy, setBusy] = useState(false)
  const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const left = due - total
  return (
    <Modal
      open
      onClose={onClose}
      title="Take payment"
      description={`Balance due ${naira(due)}. Split across methods if the guest pays in parts.`}
      footer={
        <>
          <span className={cn('mr-auto text-xs', left === 0 ? 'text-ok' : left > 0 ? 'text-ink-3' : 'text-warn')}>
            {left === 0 ? 'Balance fully covered' : left > 0 ? `${naira(left)} left to allocate` : `${naira(-left)} over balance (credit)`}
          </span>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={total <= 0}
            onClick={async () => {
              setBusy(true)
              const items = rows.filter((r) => Number(r.amount) > 0).map((r) => ({ method: r.method, amount: Number(r.amount), ref: r.ref || undefined }))
              const r = await run('folio.pay', { resId: res.id, items })
              setBusy(false)
              if (!r.ok) return toast.error('Payment not recorded', r.error)
              toast.success(`Payment of ${naira(total)} received`, items.length > 1 ? items.map((i) => `${i.method} ${naira(i.amount)}`).join(' + ') : `By ${items[0]!.method}. Receipt sent to the guest.`)
              onClose()
            }}
          >
            Record {naira(total)}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:grid-cols-[150px_130px_1fr_auto]">
            <Field label={i === 0 ? 'Method' : ''}>
              <Select value={row.method} onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, method: e.target.value as PayMethod } : r)))}>
                {methods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
            <Field label={i === 0 ? 'Amount (₦)' : ''}>
              <Input inputMode="numeric" value={row.amount} onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, amount: e.target.value.replace(/\D/g, '') } : r)))} />
            </Field>
            <Field label={i === 0 ? 'Reference' : ''} className="col-span-2 sm:col-span-1">
              <Input value={row.ref} onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, ref: e.target.value } : r)))} placeholder={row.method === 'Cash' ? 'Optional' : row.method === 'City ledger' ? guest?.company : 'Approval / transfer ref.'} />
            </Field>
            {rows.length > 1 ? (
              <button type="button" aria-label="Remove row" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="mb-1.5 rounded p-1.5 text-ink-3 hover:bg-sunken hover:text-ink">
                <X className="size-4" />
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {rows.length < 4 && (
          <button type="button" onClick={() => setRows([...rows, { method: 'Cash', amount: String(Math.max(left, 0) || ''), ref: '' }])} className="text-xs font-medium text-gold-ink hover:underline">
            + Split payment
          </button>
        )}
        {rows.some((r) => r.method === 'City ledger') && <Callout tone="info">City ledger moves the balance to {guest?.company}&apos;s account for monthly invoicing.</Callout>}
      </div>
    </Modal>
  )
}

function PinField({ pin, setPin, error, needed, approvalLabel }: { pin: string; setPin: (v: string) => void; error?: string; needed: boolean; approvalLabel: string }) {
  const user = useUser()!
  if (!needed)
    return (
      <p className="rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-2">
        {user.role === 'manager' ? 'You are signed in as a manager, so no second approval is needed.' : `Manager approval for ${approvalLabel} is switched off in Settings.`} The action is recorded in the audit log under your name.
      </p>
    )
  return (
    <div className="rounded-lg border border-gold-line bg-gold-soft/60 p-3">
      <p className="text-[13px] text-gold-ink">This needs a manager&apos;s approval. Ask the duty manager to enter their personal PIN.</p>
      <Field label="Manager PIN" error={error} className="mt-2">
        <Input type="password" inputMode="numeric" maxLength={6} autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className="w-32 tracking-[0.3em]" />
      </Field>
    </div>
  )
}

function VoidModal({ charge, onClose }: { charge: Charge; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const user = useUser()!
  const needs = useHotel((s) => s.settings?.approvals.voidNeedsApproval ?? true) && user.role !== 'manager'
  const [reason, setReason] = useState('Posted to wrong room')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Void charge"
      description={`${charge.desc} · ${naira(charge.amount)} · posted ${fmtDateTime(charge.time)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            loading={busy}
            disabled={needs && pin.length < 4}
            onClick={async () => {
              setBusy(true)
              const r = await run('folio.void', { chargeId: charge.id, reason, pin: needs ? pin : undefined })
              setBusy(false)
              if (!r.ok) return setError(r.error)
              toast.success('Charge voided', `${charge.desc} · ${naira(charge.amount)}`)
              onClose()
            }}
          >
            {needs ? 'Approve and void' : 'Void charge'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Reason">
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            {['Posted to wrong room', 'Duplicate posting', 'Guest dispute — goodwill', 'Item not served', 'Price error'].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <PinField pin={pin} setPin={setPin} error={error} needed={needs} approvalLabel="voids" />
      </div>
    </Modal>
  )
}

function DiscountModal({ resId, onClose }: { resId: string; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const user = useUser()!
  const needs = useHotel((s) => s.settings?.approvals.discountNeedsApproval ?? true) && user.role !== 'manager'
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string>()
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Apply a discount"
      description="Posted as a negative line, net of tax."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!Number(amount) || reason.length < 3 || (needs && pin.length < 4)}
            onClick={async () => {
              const r = await run('folio.discount', { resId, amount: Number(amount), reason, pin: needs ? pin : undefined })
              if (!r.ok) return setError(r.error)
              toast.success('Discount applied', naira(Number(amount)))
              onClose()
            }}
          >
            Apply discount
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Amount (₦, net)">
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Reason">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Noise complaint, goodwill" />
        </Field>
        <PinField pin={pin} setPin={setPin} error={error} needed={needs} approvalLabel="discounts" />
      </div>
    </Modal>
  )
}

function RefundModal({ resId, max, onClose }: { resId: string; max: number; onClose: () => void }) {
  const run = useHotel((s) => s.run)
  const user = useUser()!
  const needs = useHotel((s) => s.settings?.approvals.refundNeedsApproval ?? true) && user.role !== 'manager'
  const [amount, setAmount] = useState(String(max || ''))
  const [method, setMethod] = useState<PayMethod>('Bank transfer')
  const [reason, setReason] = useState('')
  const [ref, setRef] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string>()
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Issue a refund"
      description={`Up to ${naira(max)} can be refunded.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            disabled={!Number(amount) || reason.length < 3 || (needs && pin.length < 4)}
            onClick={async () => {
              const r = await run('folio.refund', { resId, amount: Number(amount), method, reason, ref: ref || undefined, pin: needs ? pin : undefined })
              if (!r.ok) return setError(r.error)
              toast.success('Refund recorded', `${naira(Number(amount))} by ${method}`)
              onClose()
            }}
          >
            Refund {naira(Number(amount) || 0)}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₦)">
            <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label="Method">
            <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
              {(['Bank transfer', 'Cash', 'Card', 'Paystack'] as PayMethod[]).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Reason">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Early departure, overpayment" />
        </Field>
        <Field label="Reference">
          <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transfer reference" />
        </Field>
        <PinField pin={pin} setPin={setPin} error={error} needed={needs} approvalLabel="refunds" />
      </div>
    </Modal>
  )
}

function TransferModal({ charge, onClose }: { charge: Charge; onClose: () => void }) {
  const reservations = useHotel((s) => s.reservations)
  const inHouse = useMemo(() => reservations.filter((r) => r.status === 'checked_in' && r.id !== charge.resId), [reservations, charge.resId])
  const look = useLookups()
  const run = useHotel((s) => s.run)
  const [to, setTo] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Move charge to another folio"
      description={`${charge.desc} · ${naira(charge.amount)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!to}
            onClick={async () => {
              const r = await run('folio.transfer', { chargeId: charge.id, toResId: to })
              if (!r.ok) return toast.error('Not moved', r.error)
              toast.success('Charge moved')
              onClose()
            }}
          >
            Move charge
          </Button>
        </>
      }
    >
      <Field label="In-house guest">
        <Select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose a room</option>
          {inHouse
            .sort((a, b) => look.roomNo(a.roomId).localeCompare(look.roomNo(b.roomId), undefined, { numeric: true }))
            .map((r) => (
              <option key={r.id} value={r.id}>
                Room {look.roomNo(r.roomId)} · {look.guestName(r.guestId)}
              </option>
            ))}
        </Select>
      </Field>
    </Modal>
  )
}

function CheckoutModal({ res, guest, room, due, pendingNights, onClose, onPay, onDone }: { res: Reservation; guest: Guest | null; room: Room | null; due: number; pendingNights: number; onClose: () => void; onPay: () => void; onDone: () => void }) {
  const run = useHotel((s) => s.run)
  const [busy, setBusy] = useState(false)
  const [cardReturn, setCardReturn] = useState('follow-up')
  const [emailInvoice, setEmailInvoice] = useState(true)
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Check out Room ${room?.number ?? ''}`}
      footer={
        due > 0 ? (
          <>
            <Button onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={onPay}>
              Take payment
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={async () => {
                setBusy(true)
                const r = await run<{ invoiceNo: string }>('reservation.checkOut', { id: res.id, emailInvoice, cardReturn })
                setBusy(false)
                if (!r.ok) return toast.error('Check-out blocked', r.error)
                toast.success(`${guest?.firstName} ${guest?.lastName} checked out`, `Invoice ${r.invoiceNo}${emailInvoice && guest?.email ? ' emailed' : ''} · Room ${room?.number} sent to housekeeping`)
                onDone()
              }}
            >
              Confirm check-out
            </Button>
          </>
        )
      }
    >
      {due > 0 ? (
        <div className="rounded-lg border border-danger/25 bg-danger-soft p-3 text-[13px] text-danger">
          <div className="font-semibold">Outstanding balance of {naira(due)}</div>
          <div className="mt-1 opacity-90">The guest can&apos;t be checked out until the folio is settled. Take payment, or move it to the company account if this is a corporate guest.</div>
        </div>
      ) : (
        <div className="text-[13px]">
          <Field label="Card return">
            <Select value={cardReturn} onChange={(e) => setCardReturn(e.target.value)}>
              <option value="follow-up">Missing or unverified - follow up</option>
              <option value="returned">All cards returned</option>
              <option value="none">No cards issued</option>
            </Select>
          </Field>
          <p className="my-3 font-medium">Checkout does not revoke door access. Complete the CardLock procedure separately.</p>
          <p>The folio is settled. Checking out will:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            {pendingNights > 0 && <li>Post the remaining {plural(pendingNights, 'room night')}</li>}
            <li>Issue the final invoice{guest?.email ? ` and email it to ${guest.email}` : ''}</li>
            <li>Mark Room {room?.number} as dirty and send a cleaning task to housekeeping</li>
            <li>Add loyalty points and send a short feedback survey</li>
          </ul>
          {guest?.email && (
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={emailInvoice} onChange={(e) => setEmailInvoice(e.target.checked)} className="accent-[var(--gold)]" /> Email the invoice
            </label>
          )}
        </div>
      )}
    </Modal>
  )
}

function InvoiceModal({ res, guest, room, charges, payments, onClose }: { res: Reservation; guest: Guest | null; room: Room | null; charges: Charge[]; payments: Payment[]; onClose: () => void }) {
  const hotel = useHotelProfile()
  const taxes = useTaxes()
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const live = useHotel((s) => s.reservations.find((r) => r.id === res.id)) ?? res
  const t = folioTotals(charges, payments, taxes)
  const final = !!live.invoiceNo
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={final ? `Invoice ${live.invoiceNo}` : 'Pro-forma invoice'}
      description={final ? 'Final invoice issued at check-out.' : 'Running bill to date. The final invoice is issued at check-out.'}
      footer={
        <>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" /> Print or save PDF
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('reservation.emailInvoice', { id: res.id })
              if (!r.ok) return toast.error('Not sent', r.error)
              toast.success('Invoice sent', `Emailed to ${guest?.email}`)
            }}
          >
            <Mail className="size-4" /> Email to guest
          </Button>
        </>
      }
    >
      <div className="print-area rounded-xl border border-line bg-white p-5 text-[#17140e] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Monogram text={hotel.codePrefix} tone="dark" className="mt-1" />
            <div>
              <div className="font-display text-2xl font-medium">{hotel.name}</div>
              <div className="mt-0.5 text-xs text-[#5a5345]">{hotel.address}</div>
              <div className="text-xs text-[#5a5345]">
                {hotel.phone} · {hotel.email}
              </div>
              <div className="text-xs text-[#5a5345]">
                TIN {hotel.tin} · {hotel.rcNumber}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold tracking-[0.12em] text-[#8a8272] uppercase">{final ? 'Tax invoice' : 'Pro-forma'}</div>
            <div className="num mt-1 font-semibold">{live.invoiceNo ?? live.code}</div>
            <div className="text-xs text-[#5a5345]">{fmtDate(final ? live.checkOut : new Date().toISOString().slice(0, 10), 'd MMMM yyyy')}</div>
            {final && <Badge tone="ok" className="mt-1.5">Paid in full</Badge>}
          </div>
        </div>
        <div className="grid-cols-1 mt-6 grid gap-4 border-y border-[#ece7dc] py-4 text-[13px] sm:grid-cols-2">
          <div>
            <div className="text-xs text-[#8a8272]">Billed to</div>
            <div className="font-medium">{guest ? `${guest.firstName} ${guest.lastName}` : 'Guest'}</div>
            {guest?.company && <div>{guest.company}</div>}
            <div className="text-[#5a5345]">{guest?.email}</div>
            <div className="text-[#5a5345]">{guest?.phone}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-xs text-[#8a8272]">Stay</div>
            <div className="font-medium">
              Room {room?.number ?? '—'} · {look.typeName(live.typeId)}
            </div>
            <div>
              {fmtDate(live.checkIn, 'd MMM yyyy')} – {fmtDate(live.checkOut, 'd MMM yyyy')} · {plural(nightsBetween(live.checkIn, live.checkOut), 'night')}
            </div>
            <div className="text-[#5a5345]">Booking {live.code}</div>
          </div>
        </div>
        <table className="mt-4 w-full text-[13px]">
          <thead>
            <tr className="text-left text-xs text-[#8a8272]">
              <th className="pb-2 font-medium">Date</th>
              <th className="pb-2 font-medium">Description</th>
              <th className="pb-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {charges
              .filter((c) => !c.void)
              .map((c) => (
                <tr key={c.id} className="border-t border-[#f0ece3]">
                  <td className="py-1.5 pr-3 whitespace-nowrap text-[#5a5345]">{fmtDate(c.date)}</td>
                  <td className="py-1.5 pr-3">{c.desc}</td>
                  <td className="num py-1.5 text-right">{naira(c.amount)}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <div className="mt-4 ml-auto w-full max-w-64 text-[13px]">
          {[
            ['Subtotal', t.net],
            [`Service charge ${Math.round(taxes.serviceRate * 100)}%`, t.service],
            ...(t.levy ? [['Levy', t.levy] as [string, number]] : []),
            [`VAT ${(taxes.vatRate * 100).toFixed(1).replace(/\.0$/, '')}%`, t.vat],
          ].map(([k, v]) => (
            <div key={k as string} className="flex justify-between py-0.5">
              <span className="text-[#5a5345]">{k}</span>
              <span className="num">{naira(v as number)}</span>
            </div>
          ))}
          <div className="flex justify-between py-1 font-semibold">
            <span>Total</span>
            <span className="num">{naira(t.total)}</span>
          </div>
          {payments.map((p) => (
            <div key={p.id} className="flex justify-between py-0.5 text-[#5a5345]">
              <span>{p.amount < 0 ? 'Refund' : 'Paid'} · {p.method}</span>
              <span className="num">{naira(-p.amount)}</span>
            </div>
          ))}
          <div className="mt-1 flex justify-between border-t-2 border-[#17140e] pt-1.5 font-semibold">
            <span>Balance</span>
            <span className="num">{naira(Math.max(0, t.balance))}</span>
          </div>
        </div>
        <div className="mt-6 border-t border-[#ece7dc] pt-3 text-xs text-[#5a5345]">
          Bank transfer: {hotel.bank.name} · {hotel.bank.account} · {hotel.bank.accountName}
        </div>
        <div className="mt-2 font-display text-lg italic">Thank you for staying with us.</div>
      </div>
    </Modal>
  )
}
