'use client'

import Link from 'next/link'
import { createContext, forwardRef, useContext, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import type { Tone } from '@/lib/format'

export type { Tone }
import { cn } from '@/lib/cn'
export { cn }

/* ── Button ───────────────────────────────────────────────────────────────── */

type Variant = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-gold text-on-gold hover:bg-gold-hover shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1px_0_rgba(0,0,0,0.14),0_1px_2px_rgba(122,92,0,0.25)]',
  dark: 'bg-ink text-canvas hover:opacity-90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(0,0,0,0.2)]',
  secondary: 'bg-surface text-ink shadow-raised hover:bg-sunken',
  ghost: 'text-ink-2 hover:bg-ink/[0.05] hover:text-ink',
  danger: 'bg-danger text-white hover:opacity-90',
  subtle: 'bg-gold-soft text-gold-ink hover:bg-gold-line/60',
}
const SIZES: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3.5 text-[13px]',
  lg: 'h-12 px-5 text-sm',
}

// Event handlers are typed as returning void in React, but async handlers
// still return a promise at runtime. Leave synchronous interactions untouched.
export function usePendingAction<T>(action: ((value: T) => unknown) | undefined) {
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  function invoke(value: T) {
    if (!action || locked.current) return
    const result = action(value)
    if (!result || typeof (result as PromiseLike<unknown>).then !== 'function') return
    locked.current = true
    setPending(true)
    return Promise.resolve(result).finally(() => {
      locked.current = false
      setPending(false)
    })
  }
  return { pending, invoke }
}

type ActionProps = ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }

export const ActionButton = forwardRef<HTMLButtonElement, ActionProps>(
  function ActionButton({ type = 'button', loading, disabled, onClick, children, className, ...props }, ref) {
    const { pending, invoke } = usePendingAction(onClick)
    const busy = loading || pending
    return (
      <button {...props} ref={ref} type={type} disabled={disabled || busy}
        className={cn(className, busy && '[&>svg]:hidden')}
        aria-busy={busy || props['aria-busy']} onClick={onClick ? invoke : undefined}>
        {busy && <span className="inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />}
        {children}
      </button>
    )
  },
)

export const Button = forwardRef<HTMLButtonElement, ActionProps & { variant?: Variant; size?: Size }>(
  function Button({ variant = 'secondary', size = 'md', className, ...props }, ref) {
    return (
      <ActionButton
        ref={ref}
        className={cn(
          'inline-flex select-none items-center justify-center gap-1.5 rounded-[10px] font-medium whitespace-nowrap transition-[background-color,color,opacity,transform] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:pointer-events-none disabled:opacity-50',
          VARIANTS[variant],
          SIZES[size],
          className,
        )}
        {...props}
      />
    )
  },
)

/* ── Badge & dot ──────────────────────────────────────────────────────────── */

const TONE: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-2 ring-1 ring-inset ring-line',
  gold: 'bg-gold-soft text-gold-ink',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  dark: 'bg-ink text-canvas',
}
const DOT: Record<Tone, string> = { neutral: 'bg-ink-3', gold: 'bg-gold', ok: 'bg-ok', warn: 'bg-warn', danger: 'bg-danger', info: 'bg-info', dark: 'bg-ink' }

export function Badge({ tone = 'neutral', dot, className, children, title }: { tone?: Tone; dot?: boolean; className?: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium whitespace-nowrap', TONE[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', DOT[tone])} />}
      {children}
    </span>
  )
}

export const Dot = ({ tone = 'neutral', className }: { tone?: Tone; className?: string }) => <span className={cn('inline-block size-2 rounded-full', DOT[tone], className)} />
export const toneBg = (tone: Tone) => DOT[tone]

/* ── Icons ────────────────────────────────────────────────────────────────── */

export type IconType = ComponentType<{ className?: string; strokeWidth?: number }>

const TILE: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-2',
  gold: 'bg-gold-soft text-gold-ink',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  dark: 'bg-ink text-gold',
}
const TILE_SIZE = { sm: 'size-7 rounded-lg [&>svg]:size-3.5', md: 'size-9 rounded-[10px] [&>svg]:size-4', lg: 'size-11 rounded-xl [&>svg]:size-5' }

/** A tinted square that holds an icon: the visual anchor for panels, stats and list rows. */
export function IconTile({ icon: Icon, tone = 'gold', size = 'md', className }: { icon: IconType; tone?: Tone; size?: keyof typeof TILE_SIZE; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center', TILE[tone], TILE_SIZE[size], className)}>
      <Icon strokeWidth={1.9} />
    </span>
  )
}

/** The staff shell provides the current screen's icon, so every page header gets one without wiring. */
export const PageIconContext = createContext<IconType | null>(null)

/* ── Layout blocks ────────────────────────────────────────────────────────── */

export function Panel({ title, subtitle, actions, className, bodyClassName, children, id, icon, tone = 'gold' }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; className?: string; bodyClassName?: string; children?: ReactNode; id?: string; icon?: IconType; tone?: Tone }) {
  return (
    <section id={id} className={cn('min-w-0 rounded-card border border-line bg-surface shadow-card', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {icon && <IconTile icon={icon} tone={tone} size="sm" />}
            <div className="min-w-0">
              {title && <h2 className="text-[13.5px] font-semibold tracking-[-0.01em]">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export function PageHeader({ title, description, actions, eyebrow, icon }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; icon?: IconType | false }) {
  const fromShell = useContext(PageIconContext)
  const Icon = icon === false ? null : (icon ?? fromShell)
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-4 gap-y-4">
      <div className="flex min-w-0 items-center gap-4">
        {Icon && (
          <span aria-hidden className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-gold-ink shadow-raised sm:inline-flex">
            <Icon className="size-[22px]" strokeWidth={1.6} />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow mb-1.5 text-[10.5px] text-gold-ink">{eyebrow}</div>}
          <h1 className="font-display text-[28px] leading-[1.08] font-medium sm:text-[32px]">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-[13px] text-ink-2">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Stat({ label, value, sub, tone, href, className, icon }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: Tone; href?: string; className?: string; icon?: IconType }) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{label}</div>
        {icon && <IconTile icon={icon} tone={tone ?? 'neutral'} size="sm" />}
      </div>
      <div className={cn('num mt-2 text-[26px] leading-none font-semibold tracking-[-0.02em]', tone === 'danger' && 'text-danger', tone === 'warn' && 'text-warn', tone === 'ok' && 'text-ok', tone === 'gold' && 'text-gold-ink')}>{value}</div>
      {sub && <div className="mt-2 text-xs text-ink-3">{sub}</div>}
    </>
  )
  const cls = cn('block min-w-0 bg-surface px-4 py-4', href && 'transition-colors hover:bg-sunken', className)
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-px overflow-hidden rounded-card border border-line bg-line shadow-card', className)}>{children}</div>
}

/* ── Form controls ────────────────────────────────────────────────────────── */

const hasW = (c?: string) => !!c && /(^|\s)(w-|min-w-|max-w-)/.test(c)
const hasH = (c?: string) => !!c && /(^|\s)h-/.test(c)
const control =
  'rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] focus:border-gold focus:outline-none focus:ring-3 focus:ring-gold/20 disabled:bg-sunken disabled:text-ink-3'

const DATE_TYPES = new Set(['date', 'month', 'datetime-local'])

/**
 * Date-type inputs report '' when cleared (the picker's Clear button, or select-all + delete).
 * Screens do date maths on that value while rendering, and an empty date throws "Invalid time
 * value" and takes the page down, so a cleared date is ignored and the field keeps its last
 * valid date. Pass allowEmpty for genuinely optional dates.
 */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { allowEmpty?: boolean }>(function Input({ className, allowEmpty, onChange, ...props }, ref) {
  const guard = !allowEmpty && DATE_TYPES.has(String(props.type)) && onChange
  return (
    <input
      ref={ref}
      className={cn(control, !hasW(className) && 'w-full', !hasH(className) && 'h-9', className)}
      onChange={guard ? (e) => { if (e.target.value) onChange(e) } : onChange}
      {...props}
    />
  )
})

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, onChange, disabled, value, ...props }, ref) {
  const { pending, invoke } = usePendingAction(onChange)
  return (
    <select ref={ref} disabled={disabled || pending} aria-busy={pending} onChange={onChange ? invoke : undefined}
      value={pending ? '__saving' : value} className={cn(control, 'h-9 pr-8', !hasW(className) && 'w-full', className)} {...props}>
      {pending && <option value="__saving">Saving…</option>}
      {children}
    </select>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(control, 'py-2', !hasW(className) && 'w-full', className)} {...props} />
})

export function Field({ label, hint, error, className, children }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <label className={cn('block min-w-0', className)}>
      <span className="mb-1.5 block text-xs font-medium text-ink-2">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-3">{hint}</span> : null}
    </label>
  )
}

export function CheckInput({ onChange, disabled, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const { pending, invoke } = usePendingAction(onChange)
  return (
    <span className="relative inline-flex shrink-0">
      <input {...props} type="checkbox" disabled={disabled || pending} aria-busy={pending} onChange={invoke}
        className={cn(props.className, pending && 'opacity-0')} />
      {pending && <Spinner className="absolute inset-0 m-auto" />}
    </span>
  )
}

export function Checkbox({ checked, onChange, label, sub, className, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode; className?: string; disabled?: boolean }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 text-[13px]', disabled && 'cursor-not-allowed opacity-60', className)}>
      <CheckInput className="mt-0.5 size-4 shrink-0 accent-[var(--gold)]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {sub && <span className="mt-0.5 block text-xs text-ink-3">{sub}</span>}
      </span>
    </label>
  )
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { pending, invoke } = usePendingAction(onChange)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || pending}
      aria-busy={pending}
      onClick={() => invoke(!checked)}
      className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', checked ? 'bg-gold' : 'bg-line-strong')}
    >
      {pending ? <Spinner className="mx-auto" /> : <span className={cn('inline-block size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />}
    </button>
  )
}

/* ── Navigation-ish ───────────────────────────────────────────────────────── */

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('scroll-thin flex gap-1 overflow-x-auto border-b border-line', className)}>
      {items.map((it) => {
        const active = it.value === value
        return (
          <button
            key={it.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn('-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors', active ? 'border-gold text-ink' : 'border-transparent text-ink-3 hover:text-ink-2')}
          >
            {it.label}
            {it.count !== undefined && <span className={cn('num rounded px-1.5 text-[11px]', active ? 'bg-gold-soft text-gold-ink' : 'bg-sunken text-ink-3')}>{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cn('scroll-thin inline-flex max-w-full min-w-0 overflow-x-auto rounded-[10px] bg-sunken p-0.5 ring-1 ring-line ring-inset', className)}>
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          aria-pressed={it.value === value}
          onClick={() => onChange(it.value)}
          className={cn('h-8 shrink-0 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-[background-color,color,box-shadow]', it.value === value ? 'bg-surface text-ink shadow-raised' : 'text-ink-3 hover:text-ink')}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Pills<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[] }) {
  return (
    <div className="scroll-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          onClick={() => onChange(it.value)}
          className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors', it.value === value ? 'border-ink bg-ink text-canvas' : 'border-line-strong bg-surface text-ink-2 hover:border-ink-3')}
        >
          {it.label}
          {it.count !== undefined && <span className="num opacity-70">{it.count}</span>}
        </button>
      ))}
    </div>
  )
}

/* ── Misc ─────────────────────────────────────────────────────────────────── */

const AV_SIZE = { sm: 'size-6 text-[10px]', md: 'size-8 text-xs', lg: 'size-11 text-sm', xl: 'size-16 text-lg' }
const AV_TONE = { gold: 'bg-gold text-on-gold', neutral: 'bg-sunken text-ink-2 ring-1 ring-line', dark: 'bg-ink text-canvas' }

export function Avatar({ initials, size = 'md', tone = 'dark', className }: { initials: string; size?: keyof typeof AV_SIZE; tone?: keyof typeof AV_TONE; className?: string }) {
  return <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', AV_SIZE[size], AV_TONE[tone], className)}>{initials}</span>
}

export function EmptyState({ title, body, action, icon }: { title: ReactNode; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-sunken text-ink-3 ring-1 ring-line ring-inset">{icon}</div>}
      <div className="text-[13.5px] font-medium">{title}</div>
      {body && <p className="mt-1 max-w-sm text-xs text-ink-3">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function KeyValue({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-1.5 text-[13px]', className)}>
      <dt className="shrink-0 text-ink-3">{label}</dt>
      <dd className="min-w-0 text-right text-ink">{children}</dd>
    </div>
  )
}

export function Table({ children, className, minWidth }: { children: ReactNode; className?: string; minWidth?: number }) {
  return (
    <div className={cn('scroll-thin overflow-x-auto', className)}>
      <table className="w-full border-collapse text-[13px]" style={minWidth ? { minWidth } : undefined}>
        {children}
      </table>
    </div>
  )
}

export function Th({ children, align = 'left', className }: { children?: ReactNode; align?: 'left' | 'right' | 'center'; className?: string }) {
  return (
    <th className={cn('border-b border-line bg-sunken/70 px-4 py-2.5 text-[10.5px] font-semibold tracking-[0.09em] whitespace-nowrap text-ink-3 uppercase', align === 'right' && 'text-right', align === 'center' && 'text-center', align === 'left' && 'text-left', className)}>
      {children}
    </th>
  )
}

export function Td({ children, align, className, colSpan }: { children?: ReactNode; align?: 'left' | 'right' | 'center'; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn('border-b border-line px-4 py-3 align-middle', align === 'right' && 'num text-right', align === 'center' && 'text-center', className)}>
      {children}
    </td>
  )
}

export function Callout({ tone = 'gold', icon, title, children, className, action }: { tone?: Tone; icon?: ReactNode; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  const border: Record<Tone, string> = { neutral: 'border-line', gold: 'border-gold-line', ok: 'border-ok/25', warn: 'border-warn/25', danger: 'border-danger/25', info: 'border-info/25', dark: 'border-ink' }
  return (
    <div className={cn('flex items-start gap-3 rounded-card border px-4 py-3 text-[13px]', TONE[tone], border[tone], className)}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">
        {title && <div className="font-medium">{title}</div>}
        {children && <div className={cn(title && 'mt-0.5', 'opacity-90')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse-soft rounded-md bg-sunken', className)} />
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent', className)} aria-label="Loading" />
}
