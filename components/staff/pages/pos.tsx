'use client'

import { MANUAL_METHODS, needsPosApproval } from '@/lib/types'
import { BedDouble, ChefHat, CreditCard, Minus, Plus, Printer, Receipt, ReceiptTextIcon, Search, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { ActionButton, Badge, Button, EmptyState, Field, Input, Panel, PageHeader, Segmented, Select, cn, usePendingAction } from '@/components/ui'
import { fmtDate, fmtDateTime, fmtTime, lagosTime } from '@/lib/dates'
import { naira, plural } from '@/lib/format'
import { withTaxes } from '@/lib/pricing'
import type { Outlet, PayMethod, PosTicket, TicketLine } from '@/lib/types'
import { useHotelProfile, useLookups, useTaxes, useToday, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'
import { outletLabel, servesOutlet } from '@/lib/types'
import { BarManager } from './inventory'
import { VipMark } from '@/components/staff/status'

type Draft = { saved?: TicketLine[]; id?: string; number?: number; outlet: Outlet; table: string; lines: TicketLine[] }
const blank = (outlet: Outlet): Draft => ({ outlet, table: outlet === 'Room service' ? '' : '4', lines: [] })

export default function Pos() {
  const [manage, setManage] = useState(false)
  const menu = useHotel((s) => s.menu)
  const allTickets = useHotel((s) => s.tickets)
  const counters = useHotel((s) => s.counters)
  const hh = useHotel((s) => s.settings?.pos.happyHour)
  const run = useHotel((s) => s.run)
  const taxes = useTaxes()
  const look = useLookups()
  const today = useToday()
  const [draft, setDraft] = useState<Draft>(blank('Restaurant'))
  const [cat, setCat] = useState('All')
  const [q, setQ] = useState('')
  const [modal, setModal] = useState<null | 'settle' | 'room' | 'void' | 'receipt'>(null)
  const [reduction, setReduction] = useState<TicketLine>()
  const [receipt, setReceipt] = useState<PosTicket | null>(null)
  const [busy, setBusy] = useState(false)

  const [drafts, setDrafts] = useState<Partial<Record<Outlet, Draft>>>({})
  const tickets = allTickets.filter(t => t.outlet === draft.outlet)
  const active = menu.filter((m) => m.active && servesOutlet(m, draft.outlet))
  const cats = ['All', ...new Set(active.map((m) => m.category))]
  const items = active.filter((m) => (cat === 'All' || m.category === cat) && m.name.toLowerCase().includes(q.trim().toLowerCase()))
  const happy = !!hh?.enabled && lagosTime() >= hh.start && lagosTime() < hh.end
  const lineTotal = (l: TicketLine) => Math.round(l.qty * (happy && l.station === 'Bar' ? l.price * (1 - (hh?.percent ?? 0) / 100) : l.price))
  const net = draft.lines.reduce((s, l) => s + lineTotal(l), 0)
  const total = withTaxes(net, taxes)
  const count = draft.lines.reduce((s, l) => s + l.qty, 0)
  const openChecks = tickets.filter((t) => t.status === 'open').sort((a, b) => a.number - b.number)
  const recent = tickets.filter((t) => t.status !== 'open').sort((a, b) => (b.closedAt ?? b.at).localeCompare(a.closedAt ?? a.at)).slice(0, 8)
  const unsent = draft.lines.some((l) => l.qty > (l.sent ?? 0))

  const add = (id: string) => {
    if (busy) return
    const m = active.find((x) => x.id === id)!
    const existing = draft.lines.find((l) => l.itemId === id)
    setDraft({ ...draft, lines: existing ? draft.lines.map((l) => (l.itemId === id ? { ...l, qty: l.qty + 1 } : l)) : [...draft.lines, { itemId: m.id, name: m.name, qty: 1, price: m.price, station: m.station }] })
  }
  const setQty = (id: string, qty: number) => {
    if (busy) return
    const saved = draft.saved?.find(l => l.itemId === id)
    if (saved && qty < saved.qty) {
      const last = draft.saved?.length === 1 && saved.qty === 1
      if (last && count > 1) return toast.info('Send the new items before cancelling the last saved item.')
      setReduction(last ? undefined : saved)
      setModal('void')
      return
    }
    setDraft({ ...draft, lines: qty <= 0 ? draft.lines.filter((l) => l.itemId !== id) : draft.lines.map((l) => (l.itemId === id ? { ...l, qty } : l)) })
  }

  /** Saves the check on the server (so other tills see it) and returns its id. */
  const save = async (send: boolean) => {
    if (!draft.lines.length) return toast.error('The ticket is empty.'), null
    setBusy(true)
    const r = await run<{ ticket: PosTicket }>('pos.save', { id: draft.id, outlet: draft.outlet, table: draft.table || undefined, lines: draft.lines, send })
    setBusy(false)
    if (!r.ok) return toast.error('Not saved', r.error), null
    if (r.queued) {
      toast.info('Saved offline', 'The order will be sent when the connection returns.')
      return null
    }
    setDraft({ ...draft, id: r.ticket.id, number: r.ticket.number, saved: r.ticket.lines, lines: r.ticket.lines })
    return r.ticket
  }

  const sendOrder = async () => {
    const stations = [...new Set(draft.lines.filter((l) => l.qty > (l.sent ?? 0)).map((l) => l.station))]
    const t = await save(true)
    if (t) toast.info('Order sent', stations.map((s) => `${s === 'Kitchen' ? 'Kitchen' : 'Bar'} ticket printed`).join(' · ') || 'Nothing new to send')
  }

  const loadCheck = (t: PosTicket) => setDraft({ id: t.id, number: t.number, outlet: t.outlet, table: t.table ?? '', saved: t.lines, lines: t.lines })
  const done = (t?: PosTicket) => {
    setModal(t ? 'receipt' : null)
    if (t) setReceipt(t)
    setDraft(blank(draft.outlet))
  }

  if (manage) return <BarManager inside={draft.outlet === 'Inside bar'} onBack={() => { setManage(false); setCat('All'); setQ('') }} />

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader
        title="Restaurant & bar"
        description="Ring up orders, send them to the kitchen or bar, and settle them or charge them to a guest's room."
        actions={
          <>
          <Button onClick={() => setManage(true)}>{draft.outlet === 'Inside bar' ? 'Manage inside bar' : 'Manage outside bar'}</Button>
          <Segmented
            value={draft.outlet}
            onChange={(v) => {
              if (busy || v === draft.outlet) return
              setDrafts({ ...drafts, [draft.outlet]: draft })
              setDraft(drafts[v] ?? blank(v))
              setCat('All')
              setQ('')
            }}
            items={[{ value: 'Restaurant', label: 'Restaurant' }, { value: 'Bar', label: 'Outside bar' }, { value: 'Inside bar', label: 'Inside bar' }, { value: 'Room service', label: 'Room service' }]}
          />
          </>
        }
      />
      {happy && <div className="mb-4 rounded-card border border-gold-line bg-gold-soft px-4 py-2.5 text-[13px] text-gold-ink">Happy hour until {hh!.end}: {hh!.percent}% off bar drinks is applied automatically.</div>}

      <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-48">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find item" className="pl-8" />
            </div>
            <div className="scroll-thin flex max-w-full gap-1.5 overflow-x-auto">
              {cats.map((c) => (
                <button key={c} type="button" onClick={() => setCat(c)} className={cn('h-8 shrink-0 rounded-full px-3 text-xs font-medium', cat === c ? 'bg-ink text-canvas' : 'bg-surface text-ink-2 ring-1 ring-line hover:ring-line-strong')}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          {!items.length && (active.length ? <Button onClick={() => { setQ(''); setCat('All') }}>No matches · Clear filters</Button> :
            <EmptyState title="No items available for sale" body="Choose Manage bar to add drinks or make them available." />)}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {items.map((m) => {
              const inTicket = draft.lines.find((l) => l.itemId === m.id)
              return (
                <button key={m.id} type="button" onClick={() => add(m.id)} className={cn('relative flex min-h-[96px] flex-col justify-between rounded-xl border bg-surface p-3 text-left transition-[border-color,transform] active:scale-[0.98]', inTicket ? 'border-gold ring-1 ring-gold/40' : 'border-line hover:border-line-strong')}>
                  <span className="text-[13px] leading-snug font-medium">{m.name}</span>
                  <span className="mt-2 flex items-end justify-between">
                    <span className="num text-[13px] text-ink-2">{naira(m.price)}</span>
                    <span className="text-[10px] font-semibold tracking-wider text-ink-3 uppercase">{m.station}</span>
                  </span>
                  {inTicket && <span className="num absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-gold text-xs font-bold text-on-gold">{inTicket.qty}</span>}
                </button>
              )
            })}
          </div>

          {openChecks.length > 0 && (
            <Panel icon={ReceiptTextIcon} className="mt-4" title="Open checks" subtitle="Tap to continue a check from any till">
              <div className="flex flex-wrap gap-2 p-3">
                {openChecks.map((t) => (
                  <button key={t.id} type="button" onClick={() => loadCheck(t)} className={cn('rounded-lg border px-3 py-2 text-left text-xs', draft.id === t.id ? 'border-gold bg-gold-soft' : 'border-line hover:bg-sunken')}>
                    <div className="font-semibold">#{t.number}</div>
                    <div className="text-ink-3">
                      {outletLabel(t.outlet)}
                      {t.table ? ` · T${t.table}` : ''} · {naira(t.net)}
                    </div>
                  </button>
                ))}
              </div>
            </Panel>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Panel
            title={`Check #${draft.number ?? counters.check}`}
            subtitle={draft.outlet === 'Room service' ? 'Room service order' : `${outletLabel(draft.outlet)} · table ${draft.table || '—'}`}
            actions={draft.outlet !== 'Room service' && <Input aria-label="Table number" value={draft.table} onChange={(e) => setDraft({ ...draft, table: e.target.value.slice(0, 6) })} className="h-8 w-16 text-center" />}
          >
            {draft.lines.length ? (
              <ul className="scroll-thin max-h-[42dvh] divide-y divide-line overflow-y-auto">
                {draft.lines.map((l) => (
                  <li key={l.itemId} className="flex items-center gap-2 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{l.name}</div>
                      <div className="text-xs text-ink-3">
                        {naira(l.price)} each{(l.sent ?? 0) > 0 ? ` · ${l.sent} sent` : ''}
                      </div>
                    </div>
                    <div className="flex items-center rounded-lg ring-1 ring-line">
                      <button type="button" aria-label="Less" onClick={() => setQty(l.itemId, l.qty - 1)} className="p-1.5 text-ink-2 hover:text-ink">
                        {l.qty === 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}
                      </button>
                      <span className="num w-6 text-center text-[13px] font-medium">{l.qty}</span>
                      <button type="button" aria-label="More" onClick={() => setQty(l.itemId, l.qty + 1)} className="p-1.5 text-ink-2 hover:text-ink">
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="num w-20 text-right text-[13px]">{naira(lineTotal(l))}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No items yet" body={active.length ? 'Tap menu items to add them to this check.' : 'Orders can begin when the menu is available.'} />
            )}
            <div className="space-y-1 border-t border-line px-4 py-3 text-[13px]">
              <div className="flex justify-between text-ink-2">
                <span>Subtotal · {plural(count, 'item')}</span>
                <span className="num">{naira(net)}</span>
              </div>
              <div className="flex justify-between text-ink-2">
                <span>Service charge and VAT</span>
                <span className="num">{naira(total.total - net)}</span>
              </div>
              <div className="flex justify-between pt-1 text-[16px] font-semibold">
                <span>Total</span>
                <span className="num">{naira(total.total)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
              <Button size="lg" onClick={sendOrder} disabled={busy || !draft.lines.length || !unsent}>
                <ChefHat className="size-4" /> {unsent ? 'Send order' : 'Sent'}
              </Button>
              <Button size="lg" variant="ghost" disabled={busy} onClick={() => {
                setReduction(undefined)
                if (draft.id) setModal('void')
                else setDraft(blank(draft.outlet))
              }}>
                <X className="size-4" /> {draft.id ? 'Void check' : 'Clear'}
              </Button>
              <Button size="lg" disabled={busy || !draft.lines.length} onClick={async () => ((draft.id && draft.lines === draft.saved) || (await save(false))) && setModal('settle')}>
                <CreditCard className="size-4" /> Settle now
              </Button>
              <Button size="lg" variant="primary" disabled={busy || !draft.lines.length} onClick={async () => ((draft.id && draft.lines === draft.saved) || (await save(false))) && setModal('room')}>
                <BedDouble className="size-4" /> Post to room
              </Button>
            </div>
          </Panel>

          <Panel icon={ReceiptTextIcon} title="Recent checks" subtitle={fmtDate(today || new Date().toISOString().slice(0, 10), 'EEEE d MMM')}>
            {recent.length ? (
              <ul className="divide-y divide-line">
                {recent.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <span className="font-medium">#{t.number}</span>
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-3">
                      {outletLabel(t.outlet)} · {fmtTime(t.closedAt ?? t.at)}
                    </span>
                    {t.status === 'void' ? <Badge tone="danger">Void</Badge> : t.settlement === 'Room' ? <Badge tone="gold">Room {look.roomNo(useHotel.getState().reservations.find((r) => r.id === t.resId)?.roomId)}</Badge> : <Badge>{t.settlement}</Badge>}
                    <span className="num w-20 text-right">{naira(withTaxes(t.net, taxes).total)}</span>
                    {t.status !== 'void' && (
                      <ActionButton
                        type="button"
                        title="Reprint receipt"
                        aria-label="Reprint receipt"
                        onClick={async () => {
                          await run('pos.reprint', { id: t.id })
                          setReceipt(t)
                          setModal('receipt')
                        }}
                        className="rounded p-1 text-ink-3 hover:bg-sunken hover:text-ink"
                      >
                        <Printer className="size-3.5" />
                      </ActionButton>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-6 text-center text-[13px] text-ink-3">No checks closed yet today</div>
            )}
          </Panel>
        </div>
      </div>

      {modal === 'settle' && draft.id && <SettleModal ticketId={draft.id} due={total.total} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'room' && draft.id && <RoomModal ticketId={draft.id} due={total.total} net={net} onClose={() => setModal(null)} onDone={done} />}
      {modal === 'void' && draft.id && <VoidCheck draft={draft} reduction={reduction} onClose={() => setModal(null)} onDone={(ticket) => {
        if (!ticket) return done()
        // Preserve unsent additions to other lines.
        const changed = draft.lines.some(l => l.qty !== draft.saved?.find(s => s.itemId === l.itemId)?.qty)
        const lines = changed ? draft.lines.flatMap(line => line.itemId === reduction?.itemId
          ? ticket.lines.filter(l => l.itemId === line.itemId) : [line]) : ticket.lines
        setDraft({ ...draft, saved: ticket.lines, lines })
        setModal(null)
      }} />}
      {modal === 'receipt' && receipt && <ReceiptModal ticketId={receipt.id} onClose={() => setModal(null)} />}
    </div>
  )
}

function SettleModal({ ticketId, due, onClose, onDone }: { ticketId: string; due: number; onClose: () => void; onDone: (t?: PosTicket) => void }) {
  const run = useHotel((s) => s.run)
  const [rows, setRows] = useState<{ method: PayMethod; amount: string }[]>([{ method: 'Card', amount: String(due) }])
  const paid = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const { pending: settling, invoke: settle } = usePendingAction(async (items: { method: PayMethod; amount: number }[]) => {
    const r = await run<{ change: number }>('pos.settle', { id: ticketId, payments: items })
    if (!r.ok) return toast.error('Not settled', r.error)
    const t = useHotel.getState().tickets.find((x) => x.id === ticketId)
    toast.success(`Check #${t?.number} settled`, `${naira(due)} · ${items.map((i) => i.method).join(' + ')}${r.change > 0 ? ` · change ${naira(r.change)}` : ''}`)
    onDone(t)
  })
  return (
    <Modal open onClose={onClose} size="sm" title={`Settle ${naira(due)}`} description="Walk-in diner, or a guest paying directly. Split across methods if needed.">
      <div className="grid grid-cols-2 gap-2">
        {MANUAL_METHODS.map((m) => (
          <Button key={m} size="lg" disabled={settling} onClick={() => settle([{ method: m, amount: due }])}>
            {m}
          </Button>
        ))}
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <div className="mb-2 text-xs font-medium text-ink-2">Split the bill</div>
        {rows.map((r, i) => (
          <div key={i} className="mb-2 grid grid-cols-[1fr_1fr_auto] gap-2">
            <Select value={r.method} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, method: e.target.value as PayMethod } : x)))}>
              {MANUAL_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
            <Input inputMode="numeric" value={r.amount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/\D/g, '') } : x)))} />
            <button type="button" aria-label="Remove" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="p-2 text-ink-3 disabled:opacity-30">
              <X className="size-4" />
            </button>
          </div>
        ))}
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setRows([...rows, { method: 'Cash', amount: String(Math.max(0, due - paid)) }])} className="text-xs font-medium text-gold-ink hover:underline">
            + Add payment
          </button>
          <Button variant="primary" disabled={settling || paid < due} onClick={() => settle(rows.filter((r) => Number(r.amount) > 0).map((r) => ({ method: r.method, amount: Number(r.amount) })))}>
            Settle {naira(paid)}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function RoomModal({ ticketId, due, net, onClose, onDone }: { ticketId: string; due: number; net: number; onClose: () => void; onDone: (t?: PosTicket) => void }) {
  const reservations = useHotel((s) => s.reservations)
  const inHouse = useMemo(() => reservations.filter((r) => r.status === 'checked_in'), [reservations])
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const [q, setQ] = useState('')
  const [pick, setPick] = useState<string | null>(null)
  const [surname, setSurname] = useState('')
  const res = inHouse.find((r) => r.id === pick)
  const g = res ? look.guest(res.guestId) : undefined
  const list = inHouse
    .filter((r) => {
      const t = q.trim().toLowerCase()
      return !t || look.roomNo(r.roomId).includes(t) || look.guestName(r.guestId).toLowerCase().includes(t)
    })
    .sort((a, b) => look.roomNo(a.roomId).localeCompare(look.roomNo(b.roomId), undefined, { numeric: true }))
  const matches = !!g && surname.trim().toLowerCase() === g.lastName.toLowerCase()
  return (
    <Modal
      open
      onClose={onClose}
      title={`Post ${naira(due)} to a room`}
      description="Only in-house guests can be charged. Confirm the surname to prevent posting to the wrong room."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!matches}
            onClick={async () => {
              const r = await run<{ room: string; guest: string }>('pos.postToRoom', { id: ticketId, resId: pick, surname })
              if (!r.ok) return toast.error('Not posted', r.error)
              const t = useHotel.getState().tickets.find((x) => x.id === ticketId)
              toast.success(`Check #${t?.number} posted to Room ${r.room}`, `${naira(net)} net now shows on ${r.guest}'s folio.`)
              onDone(t)
            }}
          >
            Post to Room {res ? look.roomNo(res.roomId) : ''}
          </Button>
        </>
      }
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Room number or guest name" className="pl-8" autoFocus />
      </div>
      <ul className="scroll-thin mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {list.map((r) => {
          const guest = look.guest(r.guestId)
          return (
            <li key={r.id}>
              <button type="button" onClick={() => { setPick(r.id); setSurname('') }} className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-sunken', pick === r.id && 'bg-gold-soft')}>
                <span className="num w-12 font-semibold">{look.roomNo(r.roomId)}</span>
                <span className="flex-1">
                  {guest?.firstName} {guest?.lastName[0]}. {guest?.vip && <VipMark />}
                </span>
                <span className="text-xs text-ink-3">out {fmtDate(r.checkOut, 'EEE d')}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {res && (
        <Field label="Guest surname" hint="Ask the guest to state their surname and sign the docket." error={surname && !matches ? "Doesn't match the guest in this room" : undefined} className="mt-4">
          <Input value={surname} onChange={(e) => setSurname(e.target.value)} autoFocus />
        </Field>
      )}
    </Modal>
  )
}

function VoidCheck({ draft, reduction, onClose, onDone }: { draft: Draft; reduction?: TicketLine; onClose: () => void; onDone: (ticket?: PosTicket) => void }) {
  const run = useHotel((s) => s.run)
  const user = useUser()!
  const requireVoids = useHotel((s) => s.settings?.approvals.voidNeedsApproval ?? true)
  const needs = needsPosApproval(user.role, draft.outlet, draft.saved ?? [], requireVoids)
  const [pending, setPending] = useState(false)
  const [reason, setReason] = useState('Guest changed order')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string>()
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={reduction ? 'Cancel one item' : 'Void this check'}
      footer={
        <>
          <Button onClick={onClose}>Keep check</Button>
          <Button
            variant="danger"
            disabled={pending || (needs && pin.length < 4)}
            onClick={async () => {
              setPending(true)
              const r = await run<{ ticket?: PosTicket }>('pos.void', {
                id: draft.id, reason, pin: needs ? pin : undefined,
                reduction: reduction && { itemId: reduction.itemId, expectedQty: reduction.qty },
              })
              setPending(false)
              setPin('')
              if (!r.ok) return setError(r.error)
              toast.success(reduction ? 'Item cancelled' : 'Check voided')
              onDone(r.ticket)
            }}
          >
            {reduction ? 'Cancel one item' : 'Void check'}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm">{outletLabel(draft.outlet)} / Check #{draft.number}
        {reduction ? ' / ' + reduction.name + ' (' + reduction.qty + ' to ' + (reduction.qty - 1) + ')' : ' / All items'}
      </p>
      {needs && <p className="mb-3 text-sm">Ask your supervisor to enter their manager PIN here to approve this cancellation.</p>}
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <Field label="Reason">
        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
          {['Guest changed order', 'Wrong item rung up', 'Guest walked out', 'Test / training'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      </Field>
      {needs && (
        <Field label="Manager PIN" className="mt-3">
          <Input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className="w-32 tracking-[0.3em]" />
        </Field>
      )}
    </Modal>
  )
}

function ReceiptModal({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const t = useHotel((s) => s.tickets.find((x) => x.id === ticketId))
  const hotel = useHotelProfile()
  const taxes = useTaxes()
  const look = useLookups()
  const [paper, setPaper] = useState<'80' | '58'>('80')
  useEffect(() => {
    try {
      const p = localStorage.getItem('sh-paper')
      if (p === '58' || p === '80') setPaper(p)
    } catch {}
  }, [])
  const tax = useMemo(() => (t ? withTaxes(t.net, taxes) : null), [t, taxes])
  if (!t || !tax) return null
  const res = t.resId ? useHotel.getState().reservations.find((r) => r.id === t.resId) : undefined
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Receipt · Check #${t.number}`}
      footer={
        <>
          <Segmented
            value={paper}
            onChange={(v) => {
              setPaper(v)
              try {
                localStorage.setItem('sh-paper', v)
              } catch {}
            }}
            items={[{ value: '80', label: '80 mm' }, { value: '58', label: '58 mm' }]}
            className="mr-auto"
          />
          <Button onClick={onClose}>Done</Button>
          <Button variant="primary" onClick={() => window.print()}>
            <Printer className="size-4" /> Print
          </Button>
        </>
      }
    >
      <div className="flex justify-center rounded-lg bg-sunken p-4">
        <div className="receipt print-area p-2" data-paper={paper}>
          <div className="text-center font-bold">{hotel.name.toUpperCase()}</div>
          <div className="text-center">{hotel.address}</div>
          <div className="text-center">{hotel.phone}</div>
          <div className="text-center">TIN {hotel.tin}</div>
          <div className="my-1 border-t border-dashed border-black" />
          <div>
            {t.status === 'open' ? 'BILL (NOT PAID)' : 'RECEIPT'} #{t.number}
            {t.reprints ? ' · REPRINT' : ''}
          </div>
          <div>{fmtDateTime(t.closedAt ?? t.at)}</div>
          <div>
            {outletLabel(t.outlet)}
            {t.table ? ` · Table ${t.table}` : ''}
          </div>
          <div>Served by {look.actor(t.by)}</div>
          <div className="my-1 border-t border-dashed border-black" />
          {t.lines.map((l) => (
            <div key={l.itemId} className="flex justify-between gap-2">
              <span>
                {l.qty} × {l.name}
              </span>
              <span className="whitespace-nowrap">{naira(l.qty * l.price)}</span>
            </div>
          ))}
          {t.happyHour && <div>Happy hour discount applied</div>}
          <div className="my-1 border-t border-dashed border-black" />
          <div className="flex justify-between"><span>Subtotal</span><span>{naira(t.net)}</span></div>
          <div className="flex justify-between"><span>Service {Math.round(taxes.serviceRate * 100)}%</span><span>{naira(tax.service)}</span></div>
          <div className="flex justify-between"><span>VAT {(taxes.vatRate * 100).toFixed(1)}%</span><span>{naira(tax.vat)}</span></div>
          <div className="flex justify-between font-bold"><span>TOTAL</span><span>{naira(tax.total)}</span></div>
          <div className="my-1 border-t border-dashed border-black" />
          {t.settlement === 'Room' ? (
            <>
              <div>Charged to Room {look.roomNo(res?.roomId)}</div>
              <div>{res ? look.guestName(res.guestId) : ''}</div>
              <div className="mt-4">Signature ____________________</div>
            </>
          ) : (
            (t.payments ?? []).map((p, i) => (
              <div key={i} className="flex justify-between">
                <span>Paid · {p.method}</span>
                <span>{naira(p.amount)}</span>
              </div>
            ))
          )}
          <div className="mt-2 text-center">Thank you · {hotel.website}</div>
        </div>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3">
        <Receipt className="size-3.5" /> Prints on any thermal printer installed on this device. Reprints are logged.
      </p>
    </Modal>
  )
}
