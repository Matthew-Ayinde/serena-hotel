'use client'

import { BanknoteIcon, ChartPieIcon, CreditCardIcon, Download, PercentIcon, Plus, TrendingUpIcon, WalletIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Modal } from '@/components/modal'
import { Button, Field, Input, Panel, PageHeader, Select, Stat, StatGrid, Table, Tabs, Td, Th } from '@/components/ui'
import { downloadCsv } from '@/lib/csv'
import { fmtDate, shift } from '@/lib/dates'
import { EXPENSE_CATEGORIES } from '@/lib/defaults'
import { naira, nairaCompact } from '@/lib/format'
import { withTaxes } from '@/lib/pricing'
import { PAY_METHODS, type Expense, type PayMethod } from '@/lib/types'
import { useQuery, useTaxes, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { toast } from '@/lib/client/toast'

type Agg<K> = { _id: K; net?: number; amount?: number }
type Data = {
  expenses: Expense[]
  charges: Agg<{ date: string; dept: string }>[]
  payments: Agg<{ date: string; method: string }>[]
  tickets: Agg<{ date: string; method: string }>[]
  posNet: number
}

export default function Accounting() {
  const today = useToday()
  const [from, setFrom] = useState(shift(today, -30))
  const [to, setTo] = useState(today)
  const { data, reload } = useQuery<Data>({ type: 'accounting', from, to })
  const taxes = useTaxes()
  const [tab, setTab] = useState<'pl' | 'cash' | 'expenses'>('pl')
  const [expense, setExpense] = useState(false)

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
  // Include retired methods only when the period contains historical transactions.
  const methods = Array.from(new Set([...PAY_METHODS, ...cash.flatMap(([, row]) => Object.keys(row))]))

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Accounting"
        description="Revenue by department, expenses and payments by method. Export to your accounting package as CSV."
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
      <Tabs className="mt-5" value={tab} onChange={setTab} items={[{ value: 'pl', label: 'Profit & loss' }, { value: 'cash', label: 'Payments by method' }, { value: 'expenses', label: 'Expenses' }]} />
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
      </div>
      {expense && <ExpenseModal onClose={() => setExpense(false)} onDone={reload} />}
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
