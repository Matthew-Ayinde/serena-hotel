'use client'

import { Camera, Check, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { openCardLock, UsbStatus } from './usb-status'
import { Badge, Button, Checkbox, Field, Input, Select, cn } from '@/components/ui'
import { freeRooms } from '@/lib/availability'
import { ID_TYPES } from '@/lib/defaults'
import { fmtDate, nightsBetween } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { withTaxes } from '@/lib/pricing'
import { isReady } from '@/lib/rooms'
import type { PayMethod } from '@/lib/types'
import { useFolio, useHotelProfile, useLookups, useSortedRooms, useTaxes, useToday } from '@/lib/client/hooks'
import { compressImage, upload, useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { SignaturePad } from './signature-pad'
import { VipMark } from './status'

const STEPS = ['Guest & ID', 'Room', 'Payment & signature']

export function CheckInModal({ resId, onClose, onDone }: { resId: string; onClose: () => void; onDone?: () => void }) {
  const res = useHotel((s) => s.reservations.find((r) => r.id === resId))
  const reservations = useHotel((s) => s.reservations)
  const run = useHotel((s) => s.run)
  const rooms = useSortedRooms()
  const look = useLookups()
  const hotel = useHotelProfile()
  const taxes = useTaxes()
  const today = useToday()
  const { totals } = useFolio(resId)
  const guest = res ? look.guest(res.guestId) : undefined

  const [step, setStep] = useState(0)
  const [idType, setIdType] = useState(guest?.idType ?? ID_TYPES[0]!)
  const [idNumber, setIdNumber] = useState(guest?.idNumber ?? res?.preCheckIn?.idNumber ?? '')
  const [idPreview, setIdPreview] = useState<string>()
  const [idFile, setIdFile] = useState<string>()
  const [uploading, setUploading] = useState(false)
  const [upgrades, setUpgrades] = useState(false)
  const [roomId, setRoomId] = useState(res?.roomId ?? '')
  const [collect, setCollect] = useState('')
  const [method, setMethod] = useState<PayMethod>('Card')
  const [ref, setRef] = useState('')
  const [keys, setKeys] = useState(Math.min(2, res?.adults ?? 1))
  const [signature, setSignature] = useState('')
  const [policy, setPolicy] = useState(false)
  const [tried, setTried] = useState<Record<number, boolean>>({})
  const [busy, setBusy] = useState(false)

  const stayIn = res && res.checkIn < today ? today : (res?.checkIn ?? today)
  const options = useMemo(() => {
    if (!res) return []
    const list = freeRooms(rooms, reservations, stayIn, res.checkOut, upgrades ? undefined : res.typeId, res.id)
    const rank = (hk: string) => (hk === 'inspected' ? 0 : hk === 'clean' ? 1 : 2)
    return list.sort((a, b) => rank(a.hk) - rank(b.hk) || a.number.localeCompare(b.number, undefined, { numeric: true }))
  }, [rooms, reservations, res, upgrades, stayIn])

  if (!res || !guest) return null
  const nights = nightsBetween(stayIn, res.checkOut)
  const room = rooms.find((r) => r.id === roomId)
  const stay = withTaxes(res.rate * nights + Math.max(0, totals.net), taxes)
  const expected = Math.max(0, stay.total - totals.paid)

  const errors: Record<number, string | null> = {
    0: idNumber.trim().length < 4 ? 'Enter the document number' : null,
    1: !roomId ? 'Select a room.' : null,
    2: !signature ? 'Guest signature required.' : !policy ? 'Confirm the guest has accepted the policies.' : null,
  }

  const next = () => {
    setTried({ ...tried, [step]: true })
    if (errors[step]) return
    if (step === 1 && !collect) setCollect(String(expected))
    setStep(step + 1)
  }

  const complete = async () => {
    setTried({ ...tried, 2: true })
    if (errors[2]) return
    setBusy(true)
    const amount = Math.round(Number(collect) || 0)
    const r = await run('reservation.checkIn', { id: res.id, roomId, idType, idNumber: idNumber.trim(), idFile, signature, keyCards: keys, payment: amount > 0 ? { method, amount, ref: ref || undefined } : undefined })
    setBusy(false)
    if (!r.ok) return toast.error('Check-in failed', r.error)
    void openCardLock().then(opened => {
      if (!opened) toast.error('Check-in saved. CardLock could not open.', 'Open it manually or retry from the folio.')
    })
    toast.success(`${guest.firstName} ${guest.lastName} checked in to Room ${room?.number}`, `${plural(keys, 'key card')} requested. Issue in CardLock and record each card in the folio.`)
    onClose()
    onDone?.()
  }

  const onIdFile = async (file?: File) => {
    if (!file) return
    setUploading(true)
    try {
      const dataUrl = await compressImage(file, 1400, 0.8)
      setIdPreview(dataUrl)
      const u = await upload(dataUrl, 'ids')
      if (u.ok) setIdFile(u.url)
      else toast.error('ID not uploaded', u.error)
    } catch (e) {
      toast.error('ID not uploaded', (e as Error).message)
    }
    setUploading(false)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          Check in · {guest.firstName} {guest.lastName} {guest.vip && <VipMark />}
        </span>
      }
      description={`${res.code} · ${look.typeName(res.typeId)} · ${fmtDate(stayIn, 'EEE d MMM')} – ${fmtDate(res.checkOut, 'EEE d MMM')} · ${plural(nights, 'night')}`}
      footer={
        <>
          {step > 0 && (
            <Button variant="ghost" className="mr-auto" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          {step < 2 ? (
            <Button variant="primary" onClick={next}>
              Continue
            </Button>
          ) : (
            <Button variant="primary" loading={busy} onClick={complete}>
              Complete check-in
            </Button>
          )}
        </>
      }
    >
      <ol className="mb-5 flex items-center gap-2 text-xs">
        {STEPS.map((s, i) => (
          <li key={s} className="flex min-w-0 flex-1 items-center gap-2">
            <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold', i < step ? 'bg-gold text-on-gold' : i === step ? 'bg-ink text-canvas' : 'bg-sunken text-ink-3 ring-1 ring-line')}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
            <span className={cn('truncate', i === step ? 'font-medium text-ink' : 'text-ink-3')}>{s}</span>
            {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-line sm:block" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid-cols-1 grid gap-5 md:grid-cols-[minmax(0,1fr)_220px]">
          <div className="space-y-3">
            <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
              <Field label="Phone">
                <Input readOnly value={guest.phone} className="bg-sunken" />
              </Field>
              <Field label="Email">
                <Input readOnly value={guest.email} className="bg-sunken" />
              </Field>
              <Field label="ID document">
                <Select value={idType} onChange={(e) => setIdType(e.target.value)}>
                  {ID_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </Select>
              </Field>
              <Field label="ID number" error={tried[0] ? errors[0] : undefined}>
                <Input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} placeholder="e.g. A12345678" />
              </Field>
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line-strong p-3 hover:bg-sunken">
              {idPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={idPreview} alt="ID scan" className="h-16 w-24 rounded-md object-cover" />
              ) : (
                <span className="flex h-16 w-24 items-center justify-center rounded-md bg-sunken text-ink-3">
                  <Camera className="size-5" />
                </span>
              )}
              <span className="min-w-0 text-[13px]">
                <span className="block font-medium">{uploading ? 'Uploading…' : idFile ? 'ID scan stored' : 'Upload or photograph ID'}</span>
                <span className="block text-xs text-ink-3">{idFile ? 'Stored securely against the guest profile' : 'JPG or PNG · uses the tablet camera on mobile'}</span>
              </span>
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onIdFile(e.target.files?.[0])} />
            </label>
          </div>
          <div className="space-y-2 rounded-xl bg-sunken p-3 text-[13px]">
            <div className="flex justify-between"><span className="text-ink-3">Source</span>{res.source}</div>
            <div className="flex justify-between"><span className="text-ink-3">Guests</span>{res.adults + res.children}</div>
            <div className="flex justify-between"><span className="text-ink-3">Previous stays</span>{guest.stays}</div>
            {guest.company && <div className="flex justify-between gap-2"><span className="text-ink-3">Company</span><span className="truncate">{guest.company}</span></div>}
            <div className="pt-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Preferences & notes</div>
            {guest.preferences.length ? <div className="text-xs">{guest.preferences.join(' · ')}</div> : null}
            {res.notes ? <div className="rounded-md bg-gold-soft px-2 py-1.5 text-xs text-gold-ink">{res.notes}</div> : !guest.preferences.length && <div className="text-xs text-ink-3">None</div>}
          </div>
        </div>
      )}

      {step === 1 && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-ink-2">Free rooms for the whole stay · {upgrades ? 'all types' : look.typeName(res.typeId)}. Inspected and clean rooms are listed first.</p>
            <Checkbox checked={upgrades} onChange={setUpgrades} label="Show upgrades" />
          </div>
          <div className="grid max-h-[46dvh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 md:grid-cols-4">
            {options.map((r) => (
              <button key={r.id} type="button" onClick={() => setRoomId(r.id)} className={cn('rounded-xl border p-3 text-left transition-colors', roomId === r.id ? 'border-gold bg-gold-soft ring-2 ring-gold/30' : 'border-line hover:border-line-strong hover:bg-sunken')}>
                <div className="flex items-center justify-between">
                  <span className="num text-lg font-semibold">{r.number}</span>
                  {r.typeId !== res.typeId && <Badge tone="gold">Upgrade</Badge>}
                </div>
                <div className="mt-0.5 truncate text-xs text-ink-3">{look.typeName(r.typeId)} · Floor {r.floor}</div>
                <div className="mt-2">
                  <Badge tone={r.hk === 'inspected' ? 'gold' : r.hk === 'clean' ? 'ok' : 'warn'} dot>
                    {r.hk === 'inspected' ? 'Inspected' : r.hk === 'clean' ? 'Clean' : 'Being cleaned'}
                  </Badge>
                </div>
              </button>
            ))}
            {!options.length && <div className="col-span-full py-8 text-center text-[13px] text-ink-3">No free rooms of this type. Tick “Show upgrades”.</div>}
          </div>
          {room && !isReady(room) && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-warn/25 bg-warn-soft px-3 py-2 text-[13px] text-warn">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              Room {room.number} hasn&apos;t been released by housekeeping yet. You can still check the guest in. Their key will work once the room is marked clean.
            </div>
          )}
          {tried[1] && errors[1] && <p className="mt-2 text-xs text-danger">{errors[1]}</p>}
        </div>
      )}

      {step === 2 && (
        <div className="grid-cols-1 grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <div className="rounded-xl border border-line bg-sunken p-3 text-[13px]">
              <div className="flex justify-between py-0.5"><span className="text-ink-2">Room {room?.number} · {naira(res.rate)} × {plural(nights, 'night')}</span><span className="num">{naira(res.rate * nights)}</span></div>
              <div className="flex justify-between py-0.5"><span className="text-ink-2">Service charge and VAT</span><span className="num">{naira(stay.service + stay.vat + stay.levy)}</span></div>
              <div className="flex justify-between border-t border-line py-0.5 pt-1.5 font-medium"><span>Stay total</span><span className="num">{naira(stay.total)}</span></div>
              <div className="flex justify-between py-0.5 text-ok"><span>Already paid</span><span className="num">{naira(-totals.paid)}</span></div>
              <div className="flex justify-between py-0.5 font-semibold"><span>Expected balance</span><span className="num">{naira(expected)}</span></div>
            </div>
            <Field label="Collect now (₦)" hint="Deposit or full prepayment">
              <Input inputMode="numeric" value={collect} onChange={(e) => setCollect(e.target.value.replace(/\D/g, ''))} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Method">
                <Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                  {(['Card', 'Cash', 'Bank transfer', 'Mobile money'] as PayMethod[]).map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Cards requested in CardLock">
                <Select value={keys} onChange={(e) => setKeys(Number(e.target.value))}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <UsbStatus />
            {method !== 'Cash' && (
              <Field label="Reference">
                <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="POS approval code or transfer reference" />
              </Field>
            )}
          </div>
          <div>
            <div className="mb-1.5 text-xs font-medium text-ink-2">Registration card</div>
            <SignaturePad onChange={setSignature} />
            <Checkbox className="mt-3" checked={policy} onChange={setPolicy} label={`Guest accepts hotel policies: check-out by ${hotel.checkOutTime}, no smoking in rooms, and incidental charges settled on departure.`} />
            {tried[2] && errors[2] && <p className="mt-2 text-xs text-danger">{errors[2]}</p>}
          </div>
        </div>
      )}
    </Modal>
  )
}
