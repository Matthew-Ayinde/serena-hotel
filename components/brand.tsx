import { cn } from '@/lib/cn'

/** The hotel logo as a small square mark (sidebar, sign-in, lock screen, printed invoices).
    Size it with a `size-*` class; it defaults to 36px. `text` and `tone` are kept for older
    call sites and no longer change how it looks. */
export function Monogram({ className }: { text?: string; className?: string; tone?: 'gold' | 'dark' | 'light' }) {
  return (
    <img
      src="/images/brand/logo.png"
      alt=""
      aria-hidden
      width={150}
      height={150}
      className={cn('size-9 shrink-0 rounded-[9px] object-cover ring-1 ring-gold/30', className)}
    />
  )
}

export function Wordmark({ name, sub, className, tone = 'gold' }: { name: string; sub?: string; className?: string; tone?: 'gold' | 'dark' | 'light' }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-3', className)}>
      <Monogram tone={tone} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-display text-[19px] font-medium tracking-[0.01em]">{name}</span>
        {sub && <span className="eyebrow mt-0.5 block truncate text-[9.5px] opacity-70">{sub}</span>}
      </span>
    </span>
  )
}
