'use client'

import { BanknoteIcon, ChartPieIcon, CreditCardIcon, Download, LandmarkIcon, PercentIcon, Plus, TrendingUpIcon, WalletIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Badge, Button, Field, Input, Panel, PageHeader, Select, Stat, StatGrid, Table, Tabs, Td, Th } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { fmtDate, fmtDateTime, shift } from '@/lib/dates'
import { EXPENSE_CATEGORIES } from '@/lib/defaults'
import { naira, nairaCompact } from '@/lib/format'
import { withTaxes } from '@/lib/pricing'
import type { CashierShift, Expense, PayMethod } from '@/lib/types'
import { useLookups, useQuery, useTaxes, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

type Agg<K> = { _id: K; net?: number; amount?: number }
type Data = {
  expenses: Expense[]
  charges: Agg<{ date: string; dept: string }>[]
  payments: Agg<{ date: string; method: string }>[]
  tickets: Agg<{ date: string; method: string }>[]
  shifts: CashierShift[]
  ledger: { _id: string; owed: number; count: number }[]
  settled: { _id: string; paid: number }[]
  posNet: number
  ledgerPayments: { id: string; company: string; amount: number; method: string; date: string; ref?: string }[]
}

export default function Accounting() {
  const today = useToday()
  const [from, setFrom] = useState(shift(today, -30))
  const [to, setTo] = useState(today)
  const { data, reload } = useQuery<Data>({ type: 'accounting', from, to })
  const taxes = useTaxes()
  const look = useLookups()
  const [tab, setTab] = useState<'pl' | 'cash' | 'ledger' | 'expenses' | 'shifts'>('pl')
  const [expense, setExpense] = useState(false)
  const [settle, setSettle] = useState<string | null>(null)

  const revenue = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of data?.charges ?? []) m.set(c._id.dept, (m.get(c._id.dept) ?? 0) + (c.net ?? 0))
    if (data?.posNet) m.set('Restaurant & bar (walk-in diners)', data.posNet)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [data])
  const totalRevenue = revenue.reduce((s, [, v]) => s + v, 0)
  const byCat = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of data?.expenses ?? []) m.set(e.category, (m.get(e.category) ?? 0) + e.amount)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [data])
  const totalExp = byCat.reduce((s, [, v]) => s + v, 0)
  const tax = withTaxes(totalRevenue, taxes)
  const cash = useMemo(() => {
    const m = new Map<string, Record<string, number>>()
    for (const p of [...(data?.payments ?? []), ...(data?.tickets ?? [])]) {
      const row = m.get(p._id.date) ?? {}
      row[p._id.method] = (row[p._id.method] ?? 0) + (p.amount ?? 0)
      m.set(p._id.date, row)
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [data])
  const methods = ['Cash', 'Card', 'Bank transfer', 'Mobile money', 'Paystack', 'City ledger']
  const receivables = (data?.ledger ?? []).filter((l) => l._id).map((l) => ({ company: l._id, owed: l.owed - (data?.settled.find((s) => s._id === l._id)?.paid ?? 0), count: l.count }))

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Accounting"
        description="Revenue by department, expenses, payments by method, company accounts and cashier shifts. Export to your accounting package as CSV."
        actions={
          <>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="From" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="To" />
            <Button
              onClick={() => {
                const rows: (string | number)[][] = []
                for (const c of data?.charges ?? []) rows.push([c._id.date, 'Revenue', c._id.dept, c.net ?? 0, ''])
                for (const p of data?.payments ?? []) rows.push([p._id.date, 'Receipt', p._id.method, p.amount ?? 0, ''])
                for (const e of data?.expenses ?? []) rows.push([e.date, 'Expense', e.category, -e.amount, e.description])
                rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])))
                downloadCsv(`journal-${from}-to-${to}.csv`, ['Date', 'Type', 'Account', 'Amount', 'Memo'], rows)
                toast.success('Journal exported', 'Import it into QuickBooks, Zoho Books or Sage.')
              }}
            >
              <Download className="size-4" /> Export journal
            </Button>
            <Button variant="primary" onClick={() => setExpense(true)}>
              <Plus className="size-4" /> Expense
            </Button>
          </>
        }
      />
      <StatGrid className="grid-cols-2 md:grid-cols-4">
        <Stat icon={BanknoteIcon} label="Net revenue" value={nairaCompact(totalRevenue)} sub={`${fmtDate(from)} – ${fmtDate(to)}`} />
        <Stat icon={WalletIcon} label="Expenses" value={nairaCompact(totalExp)} />
        <Stat icon={TrendingUpIcon} label="Operating profit" value={nairaCompact(totalRevenue - totalExp)} tone={totalRevenue - totalExp >= 0 ? 'ok' : 'danger'} />
        <Stat icon={PercentIcon} label="VAT collected" value={nairaCompact(tax.vat)} sub={`Service charge ${nairaCompact(tax.service)}`} />
      </StatGrid>
      <Tabs className="mt-5" value={tab} onChange={setTab} items={[{ value: 'pl', label: 'Profit & loss' }, { value: 'cash', label: 'Payments by method' }, { value: 'ledger', label: 'Company accounts' }, { value: 'expenses', label: 'Expenses' }, { value: 'shifts', label: 'Cashier shifts' }]} />
      <div className="mt-4">
        {tab === 'pl' && (
          <div className="grid-cols-1 grid gap-4 lg:grid-cols-2">
            <Panel icon={ChartPieIcon} title="Revenue by department" subtitle="Net of VAT and service charge">
              <Table>
                <tbody>
                  {revenue.map(([k, v]) => (
                    <tr key={k}>
                      <Td>{k}</Td>
                      <Td align="right">{naira(v)}</Td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <Td>Total revenue</Td>
                    <Td align="right">{naira(totalRevenue)}</Td>
                  </tr>
                </tbody>
              </Table>
            </Panel>
            <Panel icon={ChartPieIcon} title="Expenses by category">
              <Table>
                <tbody>
                  {byCat.map(([k, v]) => (
                    <tr key={k}>
                      <Td>{k}</Td>
                      <Td align="right">{naira(v)}</Td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <Td>Total expenses</Td>
                    <Td align="right">{naira(totalExp)}</Td>
                  </tr>
                  <tr className="font-semibold">
                    <Td>Operating profit</Td>
                    <Td align="right" className={totalRevenue - totalExp < 0 ? 'text-danger' : 'text-ok'}>
                      {naira(totalRevenue - totalExp)}
                    </Td>
                  </tr>
                </tbody>
              </Table>
            </Panel>
          </div>
        )}
        {tab === 'cash' && (
          <Panel icon={CreditCardIcon} title="Payments by method" subtitle="Use this to reconcile the cash drawer and bank statements">
            <Table minWidth={820}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  {methods.map((m) => (
                    <Th key={m} align="right">
                      {m}
                    </Th>
                  ))}
                  <Th align="right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {cash.map(([d, row]) => (
                  <tr key={d}>
                    <Td className="whitespace-nowrap">{fmtDate(d, 'EEE d MMM')}</Td>
                    {methods.map((m) => (
                      <Td key={m} align="right" className={!row[m] ? 'text-ink-3' : ''}>
                        {row[m] ? naira(row[m]) : '—'}
                      </Td>
                    ))}
                    <Td align="right" className="font-medium">
                      {naira(Object.values(row).reduce((a, b) => a + b, 0))}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}
        {tab === 'ledger' && (
          <div className="grid-cols-1 grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
            <Panel icon={LandmarkIcon} title="City ledger" subtitle="Balances moved to company accounts at check-out, less what they have paid">
              <Table>
                <thead>
                  <tr>
                    <Th>Company</Th>
                    <Th align="right">Stays</Th>
                    <Th align="right">Outstanding</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {receivables.map((r) => (
                    <tr key={r.company}>
                      <Td className="font-medium">{r.company}</Td>
                      <Td align="right">{r.count}</Td>
                      <Td align="right" className={r.owed > 0 ? 'text-danger' : 'text-ok'}>
                        {naira(r.owed)}
                      </Td>
                      <Td className="text-right">
                        {r.owed > 0 && (
                          <Button size="sm" onClick={() => setSettle(r.company)}>
                            Record payment
                          </Button>
                        )}
                      </Td>
                    </tr>
                  ))}
                  {!receivables.length && (
                    <tr>
                      <Td colSpan={4} className="py-8 text-center text-ink-3">
                        Nothing on the city ledger.
                      </Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </Panel>
            <Panel icon={LandmarkIcon} title="Recent company payments">
              <ul className="divide-y divide-line">
                {(data?.ledgerPayments ?? []).map((p) => (
                  <li key={p.id} className="flex justify-between px-4 py-2.5 text-[13px]">
                    <span>
                      {p.company}
                      <span className="block text-xs text-ink-3">
                        {fmtDate(p.date)} · {p.method}
                        {p.ref ? ` · ${p.ref}` : ''}
                      </span>
                    </span>
                    <span className="num text-ok">{naira(p.amount)}</span>
                  </li>
                ))}
                {!data?.ledgerPayments.length && <li className="px-4 py-6 text-center text-xs text-ink-3">None yet.</li>}
              </ul>
            </Panel>
          </div>
        )}
        {tab === 'expenses' && (
          <Panel icon={WalletIcon} title="Expenses" subtitle={`${data?.expenses.length ?? 0} in this period`}>
            <Table minWidth={720}>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Category</Th>
                  <Th>Description</Th>
                  <Th>Method</Th>
                  <Th align="right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {(data?.expenses ?? []).map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap">{fmtDate(e.date)}</Td>
                    <Td>{e.category}</Td>
                    <Td>
                      {e.description}
                      {e.supplier && <div className="text-xs text-ink-3">{e.supplier}</div>}
                    </Td>
                    <Td>{e.method}</Td>
                    <Td align="right">{naira(e.amount)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}
        {tab === 'shifts' && (
          <Panel icon={WalletIcon} title="Cashier shifts" subtitle="Opened and closed at the front desk and tills">
            <Table minWidth={720}>
              <thead>
                <tr>
                  <Th>Cashier</Th>
                  <Th>Opened</Th>
                  <Th>Closed</Th>
                  <Th align="right">Float</Th>
                  <Th align="right">Expected</Th>
                  <Th align="right">Counted</Th>
                  <Th>Variance</Th>
                </tr>
              </thead>
              <tbody>
                {(data?.shifts ?? []).map((s) => (
                  <tr key={s.id}>
                    <Td>{look.actor(s.userId)}</Td>
                    <Td className="whitespace-nowrap">{fmtDateTime(s.openedAt)}</Td>
                    <Td className="whitespace-nowrap">{s.closedAt ? fmtDateTime(s.closedAt) : <Badge tone="gold">Open</Badge>}</Td>
                    <Td align="right">{naira(s.float)}</Td>
                    <Td align="right">{s.expectedCash !== undefined ? naira(s.expectedCash) : '—'}</Td>
                    <Td align="right">{s.counted !== undefined ? naira(s.counted) : '—'}</Td>
                    <Td>{s.variance === undefined ? '—' : s.variance === 0 ? <Badge tone="ok">Balanced</Badge> : <Badge tone="danger">{naira(s.variance)}</Badge>}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}
      </div>
      {expense && <ExpenseModal onClose={() => setExpense(false)} onDone={reload} />}
      {settle && <SettleModal company={settle} onClose={() => setSettle(null)} onDone={reload} />}
    </div>
  )
}

function ExpenseModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const today = useToday()
  const run = useHotel((s) => s.run)
  const [f, setF] = useState({ date: today, category: EXPENSE_CATEGORIES[0]!, description: '', amount: '', method: 'Bank transfer' as PayMethod, supplier: '', ref: '' })
  return (
    <Modal
      open
      onClose={onClose}
      title="Record an expense"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!f.description || !Number(f.amount)}
            onClick={async () => {
              const r = await run('entity.save', { entity: 'expense', data: { ...f, amount: Number(f.amount), supplier: f.supplier || undefined, ref: f.ref || undefined } })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Expense recorded')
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
        <Field label="Date">
          <Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </Field>
        <Field label="Category">
          <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Field label="Amount (₦)">
          <Input inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Paid by">
          <Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PayMethod })}>
            {['Bank transfer', 'Cash', 'Card', 'Mobile money'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Supplier">
          <Input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} />
        </Field>
        <Field label="Reference">
          <Input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}

function SettleModal({ company, onClose, onDone }: { company: string; onClose: () => void; onDone: () => void }) {
  const today = useToday()
  const run = useHotel((s) => s.run)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Bank transfer')
  const [ref, setRef] = useState('')
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Payment from ${company}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!Number(amount)}
            onClick={async () => {
              const r = await run('ledger.settle', { company, amount: Number(amount), method, ref: ref || undefined, date: today })
              if (!r.ok) return toast.error('Not saved', r.error)
              toast.success('Company payment recorded')
              onDone()
              onClose()
            }}
          >
            Record {naira(Number(amount) || 0)}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Amount (₦)">
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {['Bank transfer', 'Card', 'Cash', 'Mobile money'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference">
          <Input value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
