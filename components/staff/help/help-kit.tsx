'use client'

import { ArrowRight, Check, ChevronDown, Compass, LifeBuoy, Lock, Receipt, RotateCcw, UserRound } from 'lucide-react'
import Link from 'next/link'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { Badge, cn, type IconType } from '@/components/ui'
import { FLOWS, type GuideKey, type HelpTask } from '@/lib/help'
import { ROLE_LABEL } from '@/lib/permissions'
import type { Role } from '@/lib/types'
import { NAV_GROUPS } from '../nav'

/* ── Icons per guide ──────────────────────────────────────────────────────── */

const NAV_ICONS = Object.fromEntries(NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.href.replace('/staff/', ''), i.icon])))

export function guideIcon(key: GuideKey): IconType {
  if (key === 'basics') return Compass
  if (key === 'account') return UserRound
  if (key === 'folio') return Receipt
  return (NAV_ICONS[key] as IconType | undefined) ?? LifeBuoy
}

/* ── Rich text: **Label** renders as an on-screen label chip ───────────────── */

export function Rich({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g)
  return (
    <span className={className}>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className="mx-px inline-flex items-center rounded-md border border-line-strong bg-surface px-1.5 py-px text-[0.92em] font-medium whitespace-nowrap text-ink shadow-[0_1px_0_var(--line-strong)]">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </span>
  )
}

/* ── Progress, kept per person on this device ─────────────────────────────── */

type Progress = {
  userId: string | null
  /** `${guide}:${task}` → indexes of ticked steps */
  steps: Record<string, number[]>
  /** business date → ticked routine item ids */
  routine: Record<string, string[]>
  load: (userId: string) => void
  toggleStep: (key: string, i: number) => void
  resetTask: (key: string) => void
  toggleRoutine: (date: string, id: string) => void
}

const storeKey = (id: string) => `sh-help:${id}`

export const useHelpProgress = create<Progress>((set, get) => {
  const save = () => {
    const { userId, steps, routine } = get()
    if (!userId) return
    try {
      // Only the last two weeks of routines are worth keeping.
      const recent = Object.fromEntries(Object.entries(routine).sort(([a], [b]) => b.localeCompare(a)).slice(0, 14))
      localStorage.setItem(storeKey(userId), JSON.stringify({ steps, routine: recent }))
    } catch {}
  }
  return {
    userId: null,
    steps: {},
    routine: {},
    load: (userId) => {
      if (get().userId === userId) return
      let saved: Partial<Progress> = {}
      try {
        saved = JSON.parse(localStorage.getItem(storeKey(userId)) ?? '{}')
      } catch {}
      set({ userId, steps: saved.steps ?? {}, routine: saved.routine ?? {} })
    },
    toggleStep: (key, i) => {
      const cur = get().steps[key] ?? []
      set({ steps: { ...get().steps, [key]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i] } })
      save()
    },
    resetTask: (key) => {
      const { [key]: _, ...rest } = get().steps
      set({ steps: rest })
      save()
    },
    toggleRoutine: (date, id) => {
      const cur = get().routine[date] ?? []
      set({ routine: { ...get().routine, [date]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } })
      save()
    },
  }
})

/* ── Progress ring ────────────────────────────────────────────────────────── */

export function Ring({ value, size = 44, stroke = 4, children, className }: { value: number; size?: number; stroke?: number; children?: ReactNode; className?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--gold)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} className="transition-[stroke-dashoffset] duration-500 ease-out" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children}</span>
    </span>
  )
}

/* ── A task, as a tickable walkthrough ────────────────────────────────────── */

export function TaskCard({
  guide,
  task,
  href,
  role,
  open,
  onToggle,
  compact,
}: {
  guide: GuideKey
  task: HelpTask
  href?: string
  role: Role
  open: boolean
  onToggle: () => void
  compact?: boolean
}) {
  const key = `${guide}:${task.id}`
  const done = useHelpProgress((s) => s.steps[key]) ?? []
  const toggleStep = useHelpProgress((s) => s.toggleStep)
  const resetTask = useHelpProgress((s) => s.resetTask)
  const total = task.steps.length
  const count = done.filter((i) => i < total).length
  const complete = count === total
  const restricted = task.roles && !task.roles.includes(role)
  return (
    <div id={`task-${guide}-${task.id}`} className={cn('scroll-mt-24 rounded-card border bg-surface transition-[border-color,box-shadow]', open ? 'border-gold-line shadow-card' : 'border-line hover:border-line-strong')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className={cn('flex w-full items-center gap-3 text-left', compact ? 'px-3 py-2.5' : 'px-4 py-3')}>
        <Ring value={count / total} size={compact ? 30 : 34} stroke={3}>
          {complete ? <Check className="size-3.5 text-gold-ink" strokeWidth={3} /> : <span className="num text-[10.5px] font-semibold text-ink-2">{count ? `${count}/${total}` : total}</span>}
        </Ring>
        <span className="min-w-0 flex-1">
          <span className={cn('block font-medium', compact ? 'text-[13px]' : 'text-[13.5px]')}>{task.title}</span>
          {task.when && <span className="mt-0.5 block text-xs text-ink-3">{task.when}</span>}
        </span>
        {restricted && (
          <Badge tone="neutral" className="hidden sm:inline-flex" title={`Only ${task.roles!.map((r) => ROLE_LABEL[r]).join(', ')}`}>
            <Lock className="size-3" /> {task.roles!.map((r) => ROLE_LABEL[r]).join(', ')}
          </Badge>
        )}
        <ChevronDown className={cn('size-4 shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className={cn('animate-toast border-t border-line/70', compact ? 'px-3 pt-2 pb-3' : 'px-4 pt-3 pb-4')}>
          {restricted && (
            <p className="mb-3 rounded-lg bg-sunken px-3 py-2 text-xs text-ink-2">
              <Lock className="mr-1 inline size-3" /> {ROLE_LABEL[role]} staff can’t do this themselves. Ask {task.roles!.map((r) => ROLE_LABEL[r]).join(' or ')}.
            </p>
          )}
          <ol className="relative space-y-1">
            {task.steps.map((s, i) => {
              const ticked = done.includes(i)
              const next = !ticked && task.steps.findIndex((_, j) => !done.includes(j)) === i
              return (
                <li key={i} className="relative">
                  {i < total - 1 && <span aria-hidden className={cn('absolute top-8 bottom-[-6px] left-[13px] w-px', ticked ? 'bg-gold' : 'bg-line')} />}
                  <button
                    type="button"
                    onClick={() => toggleStep(key, i)}
                    aria-pressed={ticked}
                    className={cn('group flex w-full items-start gap-3 rounded-xl px-0.5 py-1.5 text-left transition-colors', next && 'bg-gold-soft/50')}
                  >
                    <span
                      className={cn(
                        'relative z-[1] mt-px flex size-[27px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-all',
                        ticked ? 'bg-gold text-on-gold' : next ? 'bg-ink text-canvas' : 'bg-sunken text-ink-3 ring-1 ring-line group-hover:ring-ink-3',
                      )}
                    >
                      {ticked ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                    </span>
                    <Rich text={s} className={cn('pt-1 text-[13px] leading-relaxed', ticked ? 'text-ink-3 line-through decoration-ink-3/40' : 'text-ink')} />
                  </button>
                </li>
              )
            })}
          </ol>
          {task.tip && (
            <p className="mt-3 flex gap-2 rounded-lg border border-gold-line bg-gold-soft px-3 py-2 text-xs text-gold-ink">
              <LifeBuoy className="mt-px size-3.5 shrink-0" />
              <Rich text={task.tip} />
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {complete ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ok">
                <Check className="size-3.5" /> You’ve got it
              </span>
            ) : (
              <span className="text-xs text-ink-3">Tap each step as you do it</span>
            )}
            <span className="ml-auto flex items-center gap-1">
              {count > 0 && (
                <button type="button" onClick={() => resetTask(key)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-ink-3 hover:bg-sunken hover:text-ink">
                  <RotateCcw className="size-3.5" /> Reset
                </button>
              )}
              {href && (
                <Link href={href} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-ink px-3 text-xs font-medium text-canvas transition-opacity hover:opacity-90">
                  Try it now <ArrowRight className="size-3.5" />
                </Link>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Flow diagram: click a stage to learn about it ────────────────────────── */

export function FlowDiagram({ flow }: { flow: (typeof FLOWS)[number] }) {
  const [active, setActive] = useState(0)
  const stage = flow.stages[active]!
  useEffect(() => setActive(0), [flow.id])
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface shadow-card">
      <div className="border-b border-line/70 px-4 py-3">
        <h3 className="text-[13.5px] font-semibold">{flow.title}</h3>
        <p className="mt-0.5 text-xs text-ink-3">{flow.summary}</p>
      </div>
      <div className="scroll-thin overflow-x-auto px-4 pt-5 pb-2">
        <ol className="flex min-w-max items-start">
          {flow.stages.map((s, i) => (
            <li key={s.id} className="flex items-start">
              <button type="button" onClick={() => setActive(i)} aria-pressed={i === active} className="group flex w-[92px] flex-col items-center gap-2 text-center">
                <span
                  className={cn(
                    'flex size-10 items-center justify-center rounded-full text-[13px] font-semibold transition-all',
                    i === active ? 'scale-110 bg-gold text-on-gold shadow-[0_6px_16px_-6px_rgba(122,92,0,0.55)]' : i < active ? 'bg-gold-soft text-gold-ink' : 'bg-sunken text-ink-3 ring-1 ring-line group-hover:ring-ink-3',
                  )}
                >
                  {i + 1}
                </span>
                <span className={cn('text-xs leading-tight', i === active ? 'font-semibold text-ink' : 'text-ink-2')}>{s.label}</span>
              </button>
              {i < flow.stages.length - 1 && (
                <span aria-hidden className="mt-5 flex w-6 items-center">
                  <span className={cn('h-px flex-1 transition-colors', i < active ? 'bg-gold' : 'bg-line-strong')} />
                  <ArrowRight className={cn('-ml-1 size-3', i < active ? 'text-gold' : 'text-line-strong')} />
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div key={stage.id} className="animate-toast m-4 mt-2 rounded-xl bg-sunken p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-semibold">{stage.label}</span>
          <Badge tone="gold">{stage.who}</Badge>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{stage.body}</p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" disabled={active === 0} onClick={() => setActive(active - 1)} className="h-8 rounded-lg px-2.5 text-xs font-medium text-ink-2 hover:bg-surface disabled:opacity-40">
            Back
          </button>
          <button type="button" disabled={active === flow.stages.length - 1} onClick={() => setActive(active + 1)} className="h-8 rounded-lg bg-surface px-2.5 text-xs font-medium shadow-raised disabled:opacity-40">
            Next stage
          </button>
          {stage.href && (
            <Link href={stage.href} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-gold-ink hover:underline">
              See it live <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
