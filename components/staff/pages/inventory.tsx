'use client'

import { ArrowDownLeft, ArrowLeftRightIcon, ArrowRightLeft, ArrowUpRight, BoxesIcon, ChefHatIcon, ClipboardList, ClipboardListIcon, PackageMinusIcon, Plus, Scale, ShoppingCart, Trash, Trash2Icon, UtensilsCrossed } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Checkbox, Field, Input, Panel, PageHeader, Select, Stat, StatGrid, Table, Tabs, Td, Th, cn } from '@/components/ui'
import { fmtDateTime } from '@/lib/dates'
import { naira, nairaCompact } from '@/lib/format'
import type { MenuItem, MovementKind, PurchaseOrder, StockItem, StockMovement, StoreName } from '@/lib/types'
import { barStore, storeLabel, STORES } from '@/lib/types'
import { useLookups, useQuery, useUser } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

type Data = { stock: StockItem[]; movements: StockMovement[]; orders: PurchaseOrder[] }
const MV_ICON: Record<MovementKind, typeof ArrowUpRight> = { Issue: ArrowUpRight, Received: ArrowDownLeft, Transfer: ArrowRightLeft, Wastage: Trash, Count: Scale, Sale: UtensilsCrossed }

export default function Inventory() {
  const { data, reload, error } = useQuery<Data>({ type: 'inventory' })
  const run = useHotel((s) => s.run)
  const look = useLookups()
  const user = useUser()!
  const [tab, setTab] = useState<'stock' | 'movements' | 'orders' | 'menu'>('stock')
  const [store, setStore] = useState<'All' | StoreName>('All')
  const [move, setMove] = useState<StockItem | null>(null)
  const [edit, setEdit] = useState<Partial<StockItem> | null>(null)
  const [po, setPo] = useState<StockItem[] | null>(null)
  const [receive, setReceive] = useState<PurchaseOrder | null>(null)
  const stock = data?.stock ?? []
  const low = stock.filter((s) => s.onHand < s.par)
  const value = stock.reduce((s, i) => s + i.onHand * i.cost, 0)
  const wastage = (data?.movements ?? []).filter((m) => m.kind === 'Wastage').reduce((s, m) => s + Math.abs(m.qty) * (stock.find((x) => x.id === m.stockId)?.cost ?? 0), 0)
  const shown = stock.filter((s) => store === 'All' || s.store === store)
  const canManage = user.role === 'manager' || user.role === 'storekeeper'

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Inventory & purchasing"
        description="Stock in every store, reorder alerts, purchase orders, and every movement in and out. Restaurant sales deduct ingredients by recipe."
        actions={
          canManage && (
            <>
              <Button onClick={() => setEdit({ store: 'Main store', par: 10, cost: 0, unit: 'unit', supplier: '' })}>
                <Plus className="size-4" /> Stock item
              </Button>
              <Button variant="primary" disabled={!low.length} onClick={() => setPo(low)}>
                <ClipboardList className="size-4" /> Reorder {low.length} low items
              </Button>
            </>
          )
        }
      />
      {error && <p role="alert">Could not load inventory. <Button onClick={() => reload()}>Retry</Button></p>}
      {data && !error && tab === 'stock' && !shown.length && (
        <div className="mb-4 space-y-3 rounded-xl bg-gold-soft p-5 text-sm">
          <h2 className="font-semibold">{stock.length ? 'No items in this store' : 'No stock items yet'}</h2>
          {canManage ? <>
            <p>Choose a store, unit and cost. Par is the quantity you want to keep on hand. After saving, choose Move → Stock count to enter the starting quantity.</p>
            <Button variant="primary" onClick={() => setEdit({ store: store === 'All' ? 'Main store' : store, unit: 'unit', cost: 0, par: 0, supplier: '' })}>Add stock item</Button>
          </> : <p>Ask a manager or storekeeper to add stock before recording a movement.</p>}
          {!!stock.length && <Button onClick={() => setStore('All')}>Show all stores</Button>}
        </div>
      )}
      <StatGrid className="grid-cols-2 md:grid-cols-4">
        <Stat icon={BoxesIcon} label="Stock value" value={nairaCompact(value)} />
        <Stat icon={PackageMinusIcon} label="Items below par" value={low.length} tone={low.length ? 'warn' : undefined} />
        <Stat icon={Trash2Icon} label="Recent wastage" value={naira(wastage)} />
        <Stat icon={ClipboardListIcon} label="Open purchase orders" value={(data?.orders ?? []).filter((o) => o.status === 'draft' || o.status === 'sent').length} />
      </StatGrid>
      <Tabs className="mt-5" value={tab} onChange={setTab} items={[{ value: 'stock', label: 'Stock levels' }, { value: 'movements', label: 'Movements' }, { value: 'orders', label: 'Purchase orders' }, { value: 'menu', label: 'Menu & recipes' }]} />
      <div className="mt-4">
        {tab === 'stock' && (
          <Panel actions={<Select value={store} onChange={(e) => setStore(e.target.value as typeof store)} className="w-48"><option>All</option>{STORES.map((s) => <option key={s} value={s}>{storeLabel(s)}</option>)}</Select>} title={`${shown.length} items`}>
            <Table minWidth={900}>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Store</Th>
                  <Th align="right">On hand</Th>
                  <Th align="right">Par</Th>
                  <Th>Level</Th>
                  <Th align="right">Unit cost</Th>
                  <Th align="right">Value</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => {
                  const ratio = s.par ? s.onHand / s.par : 1
                  return (
                    <tr key={s.id}>
                      <Td>
                        <div className="font-medium">{s.name}</div>
                        <div className="text-xs text-ink-3">{s.supplier}</div>
                      </Td>
                      <Td className="text-ink-2">{storeLabel(s.store)}</Td>
                      <Td align="right">
                        {Math.round(s.onHand * 100) / 100} <span className="text-xs text-ink-3">{s.unit}</span>
                      </Td>
                      <Td align="right">{s.par}</Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-sunken">
                            <div className={cn('h-full rounded-full', ratio < 0.5 ? 'bg-danger' : ratio < 1 ? 'bg-warn' : 'bg-ok')} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                          </div>
                          {ratio < 0.5 ? <Badge tone="danger">Reorder now</Badge> : ratio < 1 ? <Badge tone="warn">Low</Badge> : null}
                        </div>
                      </Td>
                      <Td align="right">{naira(s.cost)}</Td>
                      <Td align="right">{naira(s.onHand * s.cost)}</Td>
                      <Td className="text-right whitespace-nowrap">
                        <Button size="sm" onClick={() => setMove(s)}>
                          Move
                        </Button>
                        {canManage && (
                          <Button size="sm" variant="ghost" onClick={() => setEdit(s)}>
                            Edit
                          </Button>
                        )}
                      </Td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          </Panel>
        )}
        {tab === 'movements' && (
          <Panel icon={ArrowLeftRightIcon} title="Recent movements" subtitle="Received, issued, transferred, wasted, counted and sold">
            {data && !data.movements.length && <p className="p-4 text-sm">No movements yet. <Button onClick={() => setTab('stock')}>Go to stock levels</Button></p>}
            <ul className="divide-y divide-line">
              {(data?.movements ?? []).map((m) => {
                const Icon = MV_ICON[m.kind]
                return (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className={cn('flex size-8 items-center justify-center rounded-lg', m.qty >= 0 ? 'bg-ok-soft text-ok' : 'bg-sunken text-ink-2')}>
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">{m.item}</div>
                      <div className="truncate text-xs text-ink-3">
                        {m.kind} · {m.note ?? m.store}
                        {m.toStore ? ` → ${m.toStore}` : ''} · {look.actor(m.by)} · {fmtDateTime(m.at)}
                      </div>
                    </div>
                    <span className={cn('num text-[13px] font-medium', m.qty >= 0 ? 'text-ok' : 'text-ink')}>
                      {m.qty > 0 ? '+' : ''}
                      {Math.round(m.qty * 100) / 100}
                    </span>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )}
        {tab === 'orders' && (
          <Panel icon={ClipboardListIcon} title="Purchase orders">
            {data && !data.orders.length && <p className="p-4 text-sm">No orders yet. Set par levels and use Reorder when stock falls below par. <Button onClick={() => setTab('stock')}>Review stock</Button></p>}
            <Table minWidth={760}>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Supplier</Th>
                  <Th>Lines</Th>
                  <Th align="right">Value</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {(data?.orders ?? []).map((o) => (
                  <tr key={o.id}>
                    <Td>
                      <div className="font-medium">{o.number}</div>
                      <div className="text-xs text-ink-3">{fmtDateTime(o.createdAt)}</div>
                    </Td>
                    <Td>{o.supplier}</Td>
                    <Td className="text-xs text-ink-2">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}</Td>
                    <Td align="right">{naira(o.lines.reduce((s, l) => s + l.qty * l.cost, 0))}</Td>
                    <Td>
                      <Badge tone={o.status === 'received' ? 'ok' : o.status === 'sent' ? 'info' : o.status === 'cancelled' ? 'neutral' : 'warn'}>{o.status}</Badge>
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      {o.status === 'draft' && canManage && (
                        <Button size="sm" onClick={async () => { const r = await run('po.status', { id: o.id, status: 'sent' }); if (!r.ok) toast.error('Not sent', r.error); else { toast.success(`${o.number} sent to ${o.supplier}`); reload() } }}>
                          Mark sent
                        </Button>
                      )}
                      {(o.status === 'sent' || o.status === 'draft') && (
                        <Button size="sm" variant="primary" onClick={() => setReceive(o)}>
                          Receive goods
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}
        {tab === 'menu' && <MenuEditor stock={stock} />}
      </div>

      {move && <MoveModal item={move} onClose={() => setMove(null)} onDone={reload} />}
      {edit && <EditStock item={edit} onClose={() => setEdit(null)} onDone={reload} />}
      {po && <PoModal items={po} onClose={() => setPo(null)} onDone={() => { reload(); setTab('orders') }} />}
      {receive && <ReceiveModal po={receive} onClose={() => setReceive(null)} onDone={reload} />}
    </div>
  )
}

type BarItem = Pick<StockItem, "id" | "name" | "unit" | "par" | "onHand" | "store">

function MoveModal({ item, onClose, onDone, bar = false }: { item: BarItem; bar?: boolean; onClose: () => void; onDone: () => void }) {
  const run = useHotel((s) => s.run)
  const [kind, setKind] = useState<'Received' | 'Issue' | 'Transfer' | 'Wastage' | 'Count'>(bar ? 'Received' : 'Issue')
  const [qty, setQty] = useState('')
  const [toStore, setToStore] = useState<StoreName>(STORES.find((s) => s !== item.store)!)
  const [note, setNote] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={item.name}
      description={`${item.onHand} ${item.unit} in ${storeLabel(item.store)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={qty === '' || Number.isNaN(Number(qty))}
            onClick={async () => {
              const r = await run('stock.move', { stockId: item.id, kind, qty: Number(qty), toStore: kind === 'Transfer' ? toStore : undefined, note: note || undefined })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Stock updated')
              onDone()
              onClose()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Movement">
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="Issue">Issue to a department</option>
            <option value="Received">Received (no purchase order)</option>
            {!bar && <option value="Transfer">Transfer to another store</option>}
            <option value="Wastage">Wastage / spoilage</option>
            <option value="Count">Stock count (set the counted quantity)</option>
          </Select>
        </Field>
        <Field label={kind === 'Count' ? `Counted quantity (${item.unit})` : `Quantity (${item.unit})`} hint={kind === 'Count' && qty ? `Variance ${Math.round((Number(qty) - item.onHand) * 100) / 100} ${item.unit}` : undefined}>
          <Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
        </Field>
        {kind === 'Transfer' && (
          <Field label="To">
            <Select value={toStore} onChange={(e) => setToStore(e.target.value as StoreName)}>
              {STORES.filter((s) => s !== item.store).map((s) => (
                <option key={s} value={s}>{storeLabel(s)}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. To outside bar, spoiled in cold room" />
        </Field>
      </div>
    </Modal>
  )
}

function EditStock({ item, onClose, onDone, bar = false }: { bar?: boolean; item: Partial<StockItem>; onClose: () => void; onDone: () => void }) {
  const run = useHotel((s) => s.run)
  const [f, setF] = useState(item)
  return (
    <Modal
      open
      onClose={onClose}
      title={item.id ? `Edit ${item.name}` : 'New stock item'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!f.name}
            onClick={async () => {
              const r = bar
                ? await run('bar.saveStock', { insideBar: f.store === 'Inside bar store', id: item.id, name: f.name, unit: f.unit, par: Number(f.par) || 0 })
                : await run('entity.save', { entity: 'stock', id: item.id, data: { name: f.name, store: f.store, unit: f.unit, par: Number(f.par) || 0, cost: Number(f.cost) || 0, supplier: f.supplier ?? '', category: f.category || undefined } })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Stock item saved', item.id ? undefined : 'Choose Move → Stock count to enter the opening quantity.')
              onDone()
              onClose()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Store">
          <Select disabled={bar} value={f.store} onChange={(e) => setF({ ...f, store: e.target.value as StoreName })}>
            {STORES.map((s) => (
              <option key={s} value={s}>{storeLabel(s)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Unit">
          <Input value={f.unit ?? ''} onChange={(e) => setF({ ...f, unit: e.target.value })} />
        </Field>
        <Field label="Par level">
          <Input inputMode="numeric" value={f.par ?? ''} onChange={(e) => setF({ ...f, par: Number(e.target.value.replace(/\D/g, '')) })} />
        </Field>
        {!bar && <>
        <Field label="Unit cost (₦)">
          <Input inputMode="numeric" value={f.cost ?? ''} onChange={(e) => setF({ ...f, cost: Number(e.target.value.replace(/\D/g, '')) })} />
        </Field>
        <Field label="Supplier">
          <Input value={f.supplier ?? ''} onChange={(e) => setF({ ...f, supplier: e.target.value })} />
        </Field>
        </>}
      </div>
    </Modal>
  )
}

function PoModal({ items, onClose, onDone }: { items: StockItem[]; onClose: () => void; onDone: () => void }) {
  const run = useHotel((s) => s.run)
  const bySupplier = useMemo(() => {
    const m = new Map<string, StockItem[]>()
    for (const i of items) m.set(i.supplier, [...(m.get(i.supplier) ?? []), i])
    return m
  }, [items])
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Draft purchase orders"
      description="Draft one order per supplier to replenish stock to twice par. Creating drafts emails the admin one shortage report."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true)
              const orders = [...bySupplier].map(([supplier, list]) => ({
                supplier, lines: list.map(i => ({ stockId: i.id, qty: Math.max(1, Math.ceil(i.par * 2 - i.onHand)), cost: i.cost })),
              }))
              const r = await run('po.create', { orders })
              setBusy(false)
              if (!r.ok) return toast.error('Could not draft orders', r.error)
              toast.success(`${orders.length} purchase orders drafted`, 'Admin email queued.')
              onDone()
              onClose()
            }}
          >
            <ShoppingCart className="size-4" /> Create {bySupplier.size} orders
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {[...bySupplier.entries()].map(([supplier, list]) => (
          <div key={supplier} className="rounded-xl border border-line">
            <div className="border-b border-line px-4 py-2 text-[13px] font-medium">{supplier}</div>
            <ul className="divide-y divide-line">
              {list.map((i) => {
                const q = Math.max(1, Math.ceil(i.par * 2 - i.onHand))
                return (
                  <li key={i.id} className="flex justify-between px-4 py-2 text-[13px]">
                    <span>
                      {q} × {i.name} <span className="text-xs text-ink-3">({i.unit})</span>
                    </span>
                    <span className="num">{naira(q * i.cost)}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  )
}

function ReceiveModal({ po, onClose, onDone }: { po: PurchaseOrder; onClose: () => void; onDone: () => void }) {
  const run = useHotel((s) => s.run)
  const [qty, setQty] = useState<Record<string, string>>(Object.fromEntries(po.lines.map((l) => [l.stockId, String(l.qty)])))
  return (
    <Modal
      open
      onClose={onClose}
      title={`Receive ${po.number}`}
      description={`${po.supplier} · enter what actually arrived`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={async () => {
              const r = await run('po.receive', { id: po.id, received: po.lines.map((l) => ({ stockId: l.stockId, qty: Number(qty[l.stockId]) || 0 })) })
              if (!r.ok) return toast.error('Not received', r.error)
              toast.success('Goods received', 'Stock levels updated and a goods-received note logged.')
              onDone()
              onClose()
            }}
          >
            Confirm receipt
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        {po.lines.map((l) => (
          <div key={l.stockId} className="flex items-center justify-between gap-3">
            <span className="text-[13px]">
              {l.name} <span className="text-xs text-ink-3">· ordered {l.qty}</span>
            </span>
            <Input inputMode="decimal" value={qty[l.stockId]} onChange={(e) => setQty({ ...qty, [l.stockId]: e.target.value.replace(/[^\d.]/g, '') })} className="w-24" />
          </div>
        ))}
      </div>
    </Modal>
  )
}

export function BarManager({ inside, onBack }: { inside: boolean; onBack: () => void }) {
  const { data, reload, error } = useQuery<{ stock: BarItem[] }>({ type: 'barStock', bar: inside ? 'inside' : 'outside' })
  const [tab, setTab] = useState<'menu' | 'stock'>('menu')
  const [edit, setEdit] = useState<Partial<BarItem> | null>(null)
  const [move, setMove] = useState<BarItem | null>(null)
  const stock = data?.stock ?? []
  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title={inside ? 'Manage inside bar' : 'Manage outside bar'} description="Set drink prices, update availability and track supplies in the bar store."
        actions={<Button onClick={onBack}>Back to till</Button>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} items={[
        { value: 'menu', label: 'Menu & recipes' }, { value: 'stock', label: 'Bar stock', count: stock.length },
      ]} />
      {error ? <p role="alert">{error} <Button onClick={reload}>Retry</Button></p>
        : !data ? <p>Loading bar stock…</p>
        : tab === 'menu' ? <MenuEditor bar inside={inside} stock={stock} />
        : <Panel title="Bar stock" icon={BoxesIcon} subtitle="Use Move to record deliveries, issues, wastage or a stock count."
            actions={<Button variant="primary" onClick={() => setEdit({ store: barStore(inside), unit: 'bottle', par: 0 })}><Plus className="size-4" />Add stock item</Button>}>
            {!stock.length && <p className="p-4 text-sm">Add a bottle or ingredient here, then link it to a drink in Menu & recipes.</p>}
            {stock.length > 0 && <Table>
              <thead><tr><Th>Item</Th><Th>On hand</Th><Th>Par level</Th><Th>Actions</Th></tr></thead>
              <tbody>{stock.map(item => (
                <tr key={item.id}>
                  <Td className="font-medium">{item.name}</Td>
                  <Td>{item.onHand} {item.unit} {item.onHand < item.par && <Badge tone="warn">Low</Badge>}</Td>
                  <Td>{item.par}</Td>
                  <Td><div className="flex gap-2">
                    <Button size="sm" onClick={() => setEdit(item)}>Edit</Button>
                    <Button size="sm" onClick={() => setMove(item)}>Move</Button>
                  </div></Td>
                </tr>
              ))}</tbody>
            </Table>}
          </Panel>}
      {edit && <EditStock bar item={edit} onClose={() => setEdit(null)} onDone={reload} />}
      {move && <MoveModal bar item={move} onClose={() => setMove(null)} onDone={reload} />}
    </div>
  )
}

function MenuEditor({ stock, bar = false, inside = false }: { inside?: boolean; stock: BarItem[]; bar?: boolean }) {
  const all = useHotel((s) => s.menu)
  const menu = bar ? all.filter((m) => m.station === 'Bar' && !!m.insideBar === inside) : all
  const run = useHotel((s) => s.run)
  const [edit, setEdit] = useState<Partial<MenuItem> | null>(null)
  return (
    <Panel icon={ChefHatIcon} title={bar ? "Bar menu" : "Menu & recipes"} subtitle="Prices shown on the till. Recipes deduct ingredients from stock when an item is sold." actions={<Button size="sm" variant="primary" onClick={() => setEdit({ insideBar: inside, station: bar ? 'Bar' : 'Kitchen', category: bar ? 'Drinks' : 'Mains', active: true, price: 0, recipe: [] })}><Plus className="size-3.5" />Add item</Button>}>
      {!menu.length && <p className="p-4 text-sm">Use Add item to set a price and station. Select Available on the till to start taking orders.</p>}
      <Table minWidth={720}>
        <thead>
          <tr>
            <Th>Item</Th>
            <Th>Category</Th>
            <Th>Station</Th>
            <Th align="right">Price</Th>
            <Th>Recipe</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {[...menu].sort((a, b) => a.category.localeCompare(b.category)).map((m) => (
            <tr key={m.id} className={cn(!m.active && 'opacity-50')}>
              <Td className="font-medium">{m.name}{!m.active && <span className="ml-2 text-xs">Off till</span>}</Td>
              <Td>{m.category}</Td>
              <Td>{m.station === 'Kitchen' ? 'Kitchen' : m.insideBar ? 'Inside bar' : 'Outside bar'}</Td>
              <Td align="right">{naira(m.price)}</Td>
              <Td className="text-xs text-ink-3">{m.recipe?.map((r) => `${r.qty} × ${stock.find((s) => s.id === r.stockId)?.name ?? (bar ? 'Other store' : r.stockId)}`).join(', ') || '—'}</Td>
              <Td className="text-right">
                <Button size="sm" variant="ghost" onClick={() => setEdit(m)}>
                  Edit
                </Button>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          title={edit.id ? `Edit ${edit.name}` : 'New menu item'}
          footer={
            <>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!edit.name}
                onClick={async () => {
                  const r = await run('entity.save', { entity: 'menu', id: edit.id, data: { name: edit.name, category: edit.category, station: edit.station, insideBar: !!edit.insideBar, price: Number(edit.price) || 0, active: edit.active !== false, recipe: (edit.recipe ?? []).filter((x) => x.stockId && x.qty > 0) } })
                  if (!r.ok) return toast.error('Not saved', r.error)
                  toast.success('Menu updated')
                  setEdit(null)
                }}
              >
                Save
              </Button>
            </>
          }
        >
          <div className="grid-cols-1 grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="Category">
              <Input value={edit.category ?? ''} onChange={(e) => setEdit({ ...edit, category: e.target.value })} />
            </Field>
            <Field label="Station">
              <Select disabled={bar || !!edit.id} value={edit.insideBar ? 'Inside' : edit.station} onChange={(e) => setEdit({ ...edit, station: e.target.value === 'Kitchen' ? 'Kitchen' : 'Bar', insideBar: e.target.value === 'Inside', recipe: [] })}>
                <option>Kitchen</option>
                <option value="Bar">Outside bar</option>
                <option value="Inside">Inside bar</option>
              </Select>
            </Field>
            <Field label="Price (₦, net)">
              <Input inputMode="numeric" value={edit.price ?? ''} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value.replace(/\D/g, '')) })} />
            </Field>
          </div>
          <div className="mt-4 text-xs font-medium text-ink-2">Recipe (deducted per item sold)</div>
          {(edit.recipe ?? []).map((r, i) => (
            <div key={i} className="mt-2 grid grid-cols-[1fr_90px_auto] gap-2">
              <Select value={r.stockId} onChange={(e) => setEdit({ ...edit, recipe: edit.recipe!.map((x, j) => (j === i ? { ...x, stockId: e.target.value } : x)) })}>
                <option value="">Choose ingredient</option>
                {bar && r.stockId && !stock.some(s => s.id === r.stockId) && <option value={r.stockId}>Other store</option>}
                {stock.filter(s => edit.station === 'Bar' ? s.store === barStore(edit.insideBar) : !['Bar store', 'Inside bar store'].includes(s.store)).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.unit})
                  </option>
                ))}
              </Select>
              <Input inputMode="decimal" value={r.qty || ''} onChange={(e) => setEdit({ ...edit, recipe: edit.recipe!.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value.replace(/[^\d.]/g, '')) } : x)) })} />
              <Button variant="ghost" onClick={() => setEdit({ ...edit, recipe: edit.recipe!.filter((_, j) => j !== i) })}>
                Remove
              </Button>
            </div>
          ))}
          {!stock.length && <p className="text-sm">Add stock under {bar ? 'Bar stock' : 'Stock levels'} before linking ingredients. You can save the menu item without a recipe.</p>}
          <button type="button" disabled={!stock.length} className="mt-2 text-xs font-medium text-gold-ink hover:underline disabled:opacity-50" onClick={() => setEdit({ ...edit, recipe: [...(edit.recipe ?? []), { stockId: '', qty: 1 }] })}>
            + Add ingredient
          </button>
          <Checkbox className="mt-4" checked={edit.active !== false} onChange={(v) => setEdit({ ...edit, active: v })} label="Available on the till" />
        </Modal>
      )}
    </Panel>
  )
}
