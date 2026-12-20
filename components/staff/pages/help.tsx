'use client'

import { AlertTriangle, ArrowRight, BookOpen, Check, ChevronDown, CircleHelp, Compass, Eye, GitBranch, Lightbulb, ListChecks, Search, Target, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, EmptyState, IconTile, PageHeader, Panel, Select, Tabs, cn } from '@/components/ui'
import { useCan, useToday } from '@/lib/client/hooks'
import { useHotel } from '@/lib/client/store'
import { FAQ, FLOWS, GLOSSARY, GUIDE_BY_KEY, ROLE_GUIDES, SCREEN_GUIDES, searchHelp, type GuideKey, type ScreenGuide } from '@/lib/help'
import { ROLE_LABEL } from '@/lib/permissions'
import { ROLES, type Role } from '@/lib/types'
import { FlowDiagram, guideIcon, Rich, Ring, TaskCard, useHelpProgress } from '../help/help-kit'
import { helpHref, useHelp } from '../help/help-panel'

type Tab = 'role' | 'guides' | 'flows' | 'glossary' | 'faq'
const TABS: Tab[] = ['role', 'guides', 'flows', 'glossary', 'faq']

export default function Help() {
  const user = useHotel((s) => s.user)!
  const params = useSearchParams()
  const router = useRouter()
  const can = useCan()
  const { startTour } = useHelp()
  const isManager = user.role === 'manager'

  const tab: Tab = TABS.includes(params.get('tab') as Tab) ? (params.get('tab') as Tab) : 'role'
  const asParam = params.get('as') as Role | null
  const viewRole: Role = isManager && asParam && ROLES.includes(asParam) ? asParam : user.role
  const viewingOther = viewRole !== user.role

  const setParams = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(next)) v === null ? p.delete(k) : p.set(k, v)
    router.replace(`/staff/help${p.size ? `?${p}` : ''}`, { scroll: false })
  }

  const guides = useMemo(() => {
    const focus = ROLE_GUIDES[viewRole].focus
    const mine = SCREEN_GUIDES.filter((g) => g.key === 'basics' || g.key === 'account' || can(`/staff/${g.key}`, viewRole))
    const rank = (g: ScreenGuide) => (g.key === 'basics' ? -1 : focus.includes(g.key) ? focus.indexOf(g.key) : 50)
    return mine.sort((a, b) => rank(a) - rank(b))
  }, [viewRole, can])

  const [query, setQuery] = useState('')
  const hits = useMemo(() => searchHelp(query, 8), [query])

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Help & guides"
        title={viewingOther ? `How ${ROLE_GUIDES[viewRole].title.toLowerCase()} works` : 'How to use the console'}
        description="Your role, every screen, and how to do each task, step by step. Tick steps off as you go; your progress is saved on this device."
        actions={
          <>
            {isManager && (
              <label className="flex items-center gap-2 text-xs text-ink-3">
                <Eye className="size-4" />
                <span className="hidden sm:inline">View as</span>
                <Select className="w-40" value={viewRole} onChange={(e) => setParams({ as: e.target.value === user.role ? null : e.target.value, guide: null, task: null })} aria-label="View help as role">
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <Button onClick={startTour}>
              <Compass className="size-4" /> Take the tour
            </Button>
          </>
        }
      />

      <div className="relative mb-6">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            placeholder="Ask anything: how do I check in, void a charge, run the night audit…"
            aria-label="Search help"
            className="h-12 w-full rounded-card border border-line bg-surface pr-11 pl-11 text-[14px] shadow-card placeholder:text-ink-3 focus:border-gold focus:ring-3 focus:ring-gold/20 focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1.5 text-ink-3 hover:bg-sunken hover:text-ink">
              <X className="size-4" />
            </button>
          )}
        </div>
        {query && (
          <div className="animate-palette absolute inset-x-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-card border border-line bg-surface shadow-pop">
            {hits.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-ink-3">Nothing matches “{query}”. Try one simple word, like “discount” or “room”.</div>
            ) : (
              <ul className="scroll-thin max-h-[50vh] overflow-y-auto p-1.5">
                {hits.map((h, i) => (
                  <li key={i}>
                    <Link href={helpHref(h)} onClick={() => setQuery('')} scroll={false} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken">
                      <IconTile icon={h.kind === 'term' ? BookOpen : h.kind === 'faq' ? CircleHelp : guideIcon(h.guide ?? 'basics')} size="sm" tone={h.kind === 'task' ? 'gold' : 'neutral'} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{h.title}</span>
                        <span className="block truncate text-xs text-ink-3">{h.kind === 'task' ? `How to · ${h.sub}` : h.sub}</span>
                      </span>
                      <ArrowRight className="size-3.5 shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <Tabs
        value={tab}
        onChange={(t) => setParams({ tab: t === 'role' ? null : t, task: null })}
        items={[
          { value: 'role', label: viewingOther ? `${ROLE_LABEL[viewRole]} role` : 'My role' },
          { value: 'guides', label: 'Screen guides', count: guides.length },
          { value: 'flows', label: 'How it flows' },
          { value: 'glossary', label: 'Glossary' },
          { value: 'faq', label: 'Troubleshooting' },
        ]}
      />

      <div className="pt-6">
        {tab === 'role' && <RoleTab role={viewRole} own={!viewingOther} guides={guides} onGuide={(g) => setParams({ tab: 'guides', guide: g, task: null })} />}
        {tab === 'guides' && <GuidesTab role={viewRole} guides={guides} current={(params.get('guide') as GuideKey) || guides[0]!.key} task={params.get('task')} onGuide={(g) => setParams({ guide: g, task: null })} />}
        {tab === 'flows' && (
          <div className="grid min-w-0 gap-4">
            {FLOWS.map((f) => (
              <FlowDiagram key={f.id} flow={f} />
            ))}
          </div>
        )}
        {tab === 'glossary' && <GlossaryTab initial={params.get('q') ?? ''} onGuide={(g) => setParams({ tab: 'guides', guide: g, task: null, q: null })} />}
        {tab === 'faq' && <FaqTab role={viewRole} highlight={params.get('q')} />}
      </div>
    </div>
  )
}

/* ── My role ──────────────────────────────────────────────────────────────── */

function RoleTab({ role, own, guides, onGuide }: { role: Role; own: boolean; guides: ScreenGuide[]; onGuide: (g: GuideKey) => void }) {
  const g = ROLE_GUIDES[role]
  const user = useHotel((s) => s.user)!
  const today = useToday() || 'today'
  const ticked = useHelpProgress((s) => s.routine[today]) ?? []
  const toggle = useHelpProgress((s) => s.toggleRoutine)
  const allItems = g.routine.flatMap((p) => p.items)
  const doneCount = allItems.filter((i) => ticked.includes(i.id)).length
  const screens = guides.filter((x) => x.key !== 'basics')
  const [open, setOpen] = useState<string | null>(null)
  const starters = g.focus
    .filter((k) => guides.some((x) => x.key === k))
    .slice(0, 4)
    .map((k) => ({ guide: GUIDE_BY_KEY[k], task: GUIDE_BY_KEY[k].tasks[0]! }))
    .filter((s) => s.task)

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="grain relative overflow-hidden rounded-card bg-noir p-6 text-cream shadow-card sm:p-8">
        <div aria-hidden className="absolute -top-24 -right-24 size-72 rounded-full bg-gold/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-6">
          <div className="min-w-0 flex-1 basis-[420px]">
            <div className="eyebrow text-[10.5px] text-gold">{own ? `Signed in as ${user.name}` : 'Training view'}</div>
            <h2 className="mt-2 font-display text-[30px] leading-[1.1] font-medium sm:text-[36px]">{g.title}</h2>
            <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-cream/75">{g.mission}</p>
          </div>
          <div className="flex gap-6">
            <div className="text-center">
              <Ring value={allItems.length ? doneCount / allItems.length : 0} size={84} stroke={6}>
                <span className="num text-[20px] font-semibold text-cream">
                  {doneCount}
                  <span className="text-[13px] font-medium text-cream/50"> / {allItems.length}</span>
                </span>
              </Ring>
              <div className="mt-2 text-[10.5px] font-semibold tracking-[0.14em] text-cream/50 uppercase">Today’s routine</div>
            </div>
            <div className="text-center">
              <div className="flex size-[84px] items-center justify-center rounded-full ring-1 ring-cream/15">
                <span className="num text-[24px] font-semibold">{screens.length}</span>
              </div>
              <div className="mt-2 text-[10.5px] font-semibold tracking-[0.14em] text-cream/50 uppercase">Screens</div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Panel icon={ListChecks} title="Your daily routine" subtitle={own ? 'Tick items off as you go. Resets every business day.' : 'What this role does each shift'} actions={doneCount === allItems.length && allItems.length > 0 ? <Badge tone="ok" dot>All done</Badge> : undefined}>
          <div className="divide-y divide-line/70">
            {g.routine.map((phase) => (
              <div key={phase.phase} className="px-4 py-3">
                <div className="mb-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">{phase.phase}</div>
                <ul className="space-y-0.5">
                  {phase.items.map((it) => {
                    const on = ticked.includes(it.id)
                    return (
                      <li key={it.id} className="group flex items-center gap-2">
                        <button type="button" onClick={() => toggle(today, it.id)} aria-pressed={on} className="flex min-w-0 flex-1 items-start gap-3 rounded-lg px-1.5 py-1.5 text-left hover:bg-sunken">
                          <span className={cn('mt-px flex size-[18px] shrink-0 items-center justify-center rounded-md border transition-colors', on ? 'border-gold bg-gold text-on-gold' : 'border-line-strong bg-surface')}>
                            {on && <Check className="size-3" strokeWidth={3} />}
                          </span>
                          <span className={cn('text-[13px] leading-snug', on ? 'text-ink-3 line-through decoration-ink-3/40' : 'text-ink')}>{it.text}</span>
                        </button>
                        {it.href && (
                          <Link href={it.href} className="shrink-0 rounded-md p-1.5 text-ink-3 opacity-60 transition-opacity group-hover:opacity-100 hover:bg-sunken hover:text-ink" aria-label="Go there" title="Go there">
                            <ArrowRight className="size-3.5" />
                          </Link>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel icon={Target} title="What you’re responsible for">
            <ul className="space-y-2 p-4">
              {g.responsibilities.map((r) => (
                <li key={r} className="flex gap-2.5 text-[13px]">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-gold" />
                  {r}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel icon={AlertTriangle} tone="warn" title="Watch out for">
            <ul className="space-y-3 p-4">
              {g.watchOut.map((w) => (
                <li key={w} className="text-[13px] leading-relaxed text-ink-2">
                  {w}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <section>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">{own ? 'Your screens' : 'Screens this role can open'}</h2>
            <p className="mt-0.5 text-xs text-ink-3">Set by the general manager in Settings → Roles & permissions. Click one to learn it.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {screens.map((s) => {
            const main = g.focus.includes(s.key)
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => onGuide(s.key)}
                className="group flex flex-col rounded-card border border-line bg-surface p-4 text-left shadow-card transition-[border-color,transform] hover:-translate-y-0.5 hover:border-gold-line"
              >
                <div className="flex items-center gap-3">
                  <IconTile icon={guideIcon(s.key)} tone={main ? 'gold' : 'neutral'} />
                  <span className="min-w-0 flex-1 text-[13.5px] font-semibold">{s.title}</span>
                  {main && <Badge tone="gold">Main</Badge>}
                </div>
                <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-ink-3">{s.summary}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-gold-ink">
                  {s.tasks.length} how-to{s.tasks.length === 1 ? '' : 's'} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {starters.length > 0 && (
        <section>
          <h2 className="text-[15px] font-semibold">Start here</h2>
          <p className="mt-0.5 mb-3 text-xs text-ink-3">The tasks you’ll do most. Open one and tick each step as you try it.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            {starters.map(({ guide, task }) => (
              <TaskCard key={`${guide.key}-${task.id}`} guide={guide.key} task={task} role={role} href={guide.href} open={open === `${guide.key}:${task.id}`} onToggle={() => setOpen(open === `${guide.key}:${task.id}` ? null : `${guide.key}:${task.id}`)} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/* ── Screen guides ────────────────────────────────────────────────────────── */

function GuidesTab({ role, guides, current, task, onGuide }: { role: Role; guides: ScreenGuide[]; current: GuideKey; task: string | null; onGuide: (g: GuideKey) => void }) {
  const can = useCan()
  const guide = guides.find((g) => g.key === current) ?? GUIDE_BY_KEY[current] ?? guides[0]!
  const locked = !guides.some((g) => g.key === guide.key)
  const [open, setOpen] = useState<Set<string>>(new Set(task ? [task] : []))
  const focus = ROLE_GUIDES[role].focus

  useEffect(() => {
    setOpen(new Set(task ? [task] : []))
    if (!task) return
    const t = setTimeout(() => document.getElementById(`task-${guide.key}-${task}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    return () => clearTimeout(t)
  }, [guide.key, task])

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const Icon = guideIcon(guide.key)
  const canOpen = guide.key !== 'basics' && can(guide.href.split('?')[0]!)

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
      <nav aria-label="Guides" className="hidden lg:block">
        <div className="sticky top-20 space-y-0.5">
          {guides.map((g) => {
            const GIcon = guideIcon(g.key)
            const active = g.key === guide.key
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => onGuide(g.key)}
                aria-current={active ? 'page' : undefined}
                className={cn('flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] transition-colors', active ? 'bg-surface font-semibold shadow-raised' : 'text-ink-2 hover:bg-ink/[0.04] hover:text-ink')}
              >
                <GIcon className={cn('size-4 shrink-0', active ? 'text-gold-ink' : 'text-ink-3')} strokeWidth={1.9} />
                <span className="min-w-0 flex-1 truncate">{g.title}</span>
                {focus.includes(g.key) && <span className="size-1.5 rounded-full bg-gold" title="One of your main screens" />}
              </button>
            )
          })}
        </div>
      </nav>

      <div className="min-w-0">
        <Select className="mb-4 lg:hidden" value={guide.key} onChange={(e) => onGuide(e.target.value as GuideKey)} aria-label="Choose a guide">
          {guides.map((g) => (
            <option key={g.key} value={g.key}>
              {g.title}
            </option>
          ))}
        </Select>

        <div key={guide.key} className="animate-toast space-y-6">
          <header className="flex flex-wrap items-start gap-4">
            <IconTile icon={Icon} size="lg" />
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="font-display text-[26px] leading-tight font-medium">{guide.title}</h2>
              <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-ink-2">{guide.summary}</p>
            </div>
            {canOpen && !locked && (
              <Link href={guide.href} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-gold px-3.5 text-[13px] font-medium text-on-gold shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:bg-gold-hover">
                Open screen <ArrowRight className="size-4" />
              </Link>
            )}
          </header>

          {locked && <p className="rounded-card border border-line bg-sunken px-4 py-3 text-[13px] text-ink-2">This role can’t open this screen. Access is set in Settings → Roles & permissions.</p>}

          <section>
            <h3 className="mb-3 text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">What’s on the screen</h3>
            <ol className="grid gap-2.5 sm:grid-cols-2">
              {guide.layout.map((l, i) => (
                <li key={l.name} className="flex gap-3 rounded-xl border border-line bg-surface p-3.5">
                  <span className="num flex size-6 shrink-0 items-center justify-center rounded-lg bg-ink text-[11px] font-semibold text-canvas">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold">{l.name}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{l.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">How to · {guide.tasks.length}</h3>
              <button type="button" onClick={() => setOpen(open.size === guide.tasks.length ? new Set() : new Set(guide.tasks.map((t) => t.id)))} className="inline-flex items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink">
                <ChevronDown className={cn('size-3.5 transition-transform', open.size === guide.tasks.length && 'rotate-180')} />
                {open.size === guide.tasks.length ? 'Collapse all' : 'Expand all'}
              </button>
            </div>
            <div className="space-y-2.5">
              {guide.tasks.map((t) => (
                <TaskCard key={t.id} guide={guide.key} task={t} role={role} href={canOpen && !locked ? guide.href : undefined} open={open.has(t.id)} onToggle={() => toggle(t.id)} />
              ))}
            </div>
          </section>

          {guide.tips.length > 0 && (
            <section className="rounded-card border border-gold-line bg-gold-soft/60 p-4">
              <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-gold-ink">
                <Lightbulb className="size-4" /> Good to know
              </h3>
              <ul className="space-y-1.5">
                {guide.tips.map((t) => (
                  <li key={t} className="text-[13px] leading-relaxed text-ink-2">
                    <Rich text={t} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {guide.related.length > 0 && (
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">
                <GitBranch className="size-3.5" /> Works with
              </h3>
              <div className="flex flex-wrap gap-2">
                {guide.related.map((k) => {
                  const r = GUIDE_BY_KEY[k]
                  const RIcon = guideIcon(k)
                  return (
                    <button key={k} type="button" onClick={() => onGuide(k)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink-2 hover:border-ink-3 hover:text-ink">
                      <RIcon className="size-3.5" /> {r.title}
                    </button>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── Glossary ─────────────────────────────────────────────────────────────── */

function GlossaryTab({ initial, onGuide }: { initial: string; onGuide: (g: GuideKey) => void }) {
  const [q, setQ] = useState(initial)
  useEffect(() => setQ(initial), [initial])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term)).filter((g) => !t || g.term.toLowerCase().includes(t) || g.body.toLowerCase().includes(t))
  }, [q])
  return (
    <div>
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter terms" aria-label="Filter glossary" className="h-9 w-full rounded-[10px] border border-line-strong bg-surface pr-3 pl-9 text-[13px] focus:border-gold focus:ring-3 focus:ring-gold/20 focus:outline-none" />
      </div>
      {list.length === 0 ? (
        <Panel>
          <EmptyState title="No terms match" body="Try a shorter word." />
        </Panel>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((g) => (
            <div key={g.term} className="flex flex-col rounded-card border border-line bg-surface p-4 shadow-card">
              <dt className="font-display text-[19px] leading-tight font-medium">{g.term}</dt>
              <dd className="mt-1.5 flex-1 text-[13px] leading-relaxed text-ink-2">{g.body}</dd>
              {g.guide && (
                <button type="button" onClick={() => onGuide(g.guide!)} className="mt-3 inline-flex items-center gap-1 self-start text-xs font-medium text-gold-ink hover:underline">
                  {GUIDE_BY_KEY[g.guide].title} guide <ArrowRight className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

/* ── Troubleshooting ──────────────────────────────────────────────────────── */

function FaqTab({ role, highlight }: { role: Role; highlight: string | null }) {
  const [showAll, setShowAll] = useState(false)
  const mine = FAQ.filter((f) => !f.roles || f.roles.includes(role))
  const list = showAll ? FAQ : mine
  const [open, setOpen] = useState<string | null>(highlight)
  useEffect(() => setOpen(highlight), [highlight])
  return (
    <div className="max-w-3xl">
      <div className="space-y-2">
        {list.map((f) => {
          const on = open === f.q
          return (
            <div key={f.q} className={cn('rounded-card border bg-surface transition-colors', on ? 'border-gold-line shadow-card' : 'border-line')}>
              <button type="button" onClick={() => setOpen(on ? null : f.q)} aria-expanded={on} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                <CircleHelp className={cn('size-[18px] shrink-0', on ? 'text-gold-ink' : 'text-ink-3')} />
                <span className="flex-1 text-[13.5px] font-medium">{f.q}</span>
                <ChevronDown className={cn('size-4 shrink-0 text-ink-3 transition-transform', on && 'rotate-180')} />
              </button>
              {on && <p className="animate-toast px-4 pb-4 pl-[46px] text-[13px] leading-relaxed text-ink-2">{f.a}</p>}
            </div>
          )
        })}
      </div>
      {mine.length < FAQ.length && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="mt-4 text-xs font-medium text-ink-2 hover:text-ink">
          {showAll ? 'Show only questions for this role' : `Show all ${FAQ.length} questions`}
        </button>
      )}
      <p className="mt-6 text-xs text-ink-3">Still stuck? Ask the general manager. Every action is in the audit log, so nothing is lost.</p>
    </div>
  )
}
