import { cn } from '@/lib/cn'

/** The Serena monogram: an italic serif mark inside a fine gold frame. */
export function Monogram({ text = 'SH', className, tone = 'gold' }: { text?: string; className?: string; tone?: 'gold' | 'dark' | 'light' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[9px] border font-display text-[17px] leading-none font-medium italic',
        tone === 'gold' && 'border-gold/70 text-gold',
        tone === 'dark' && 'border-ink/25 text-ink',
        tone === 'light' && 'border-cream/40 text-cream',
        'size-9',
        className,
      )}
    >
      {text}
    </span>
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
