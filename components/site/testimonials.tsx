import { Star } from 'lucide-react'
import Image from 'next/image'
import { cn } from '@/lib/cn'
import type { Testimonial } from '@/lib/types'

const optimisable = (url: string) => url.startsWith('/') || url.startsWith('https://res.cloudinary.com/')
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('flex gap-0.5', className)} aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => <Star key={i} className={cn('size-3.5', i < value ? 'fill-current' : 'opacity-25')} />)}
    </span>
  )
}

function Avatar({ t, dark }: { t: Testimonial; dark?: boolean }) {
  return (
    <span className="relative shrink-0">
      <span className={cn('relative flex size-14 items-center justify-center overflow-hidden rounded-full ring-2 ring-offset-2', dark ? 'ring-gold/60 ring-offset-noir' : 'ring-gold/40 ring-offset-surface')}>
        {t.photo ? (
          <Image src={t.photo} alt={t.name} fill sizes="56px" unoptimized={!optimisable(t.photo)} className="object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center bg-gradient-to-br from-gold to-gold-hover font-display text-[20px] text-on-gold">{initials(t.name)}</span>
        )}
      </span>
      <span className={cn('absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-gold text-on-gold ring-2', dark ? 'ring-noir' : 'ring-surface')}>
        <Star className="size-2.5 fill-current" />
      </span>
    </span>
  )
}

/** Rating summary for the section header. */
export function ReviewSummary({ items }: { items: Testimonial[] }) {
  const rated = items.filter((t) => t.rating)
  if (!rated.length) return null
  const avg = rated.reduce((s, t) => s + t.rating!, 0) / rated.length
  return (
    <div className="flex items-center gap-5">
      <div className="flex -space-x-2">
        {items.slice(0, 4).map((t) => (
          <span key={t.id} className="relative flex size-11 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-gold to-gold-hover ring-[3px] ring-canvas">
            {t.photo ? <Image src={t.photo} alt="" fill sizes="44px" unoptimized={!optimisable(t.photo)} className="object-cover" /> : <span className="font-display text-[14px] text-on-gold">{initials(t.name)}</span>}
          </span>
        ))}
      </div>
      <div>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[34px] leading-none">{avg.toFixed(1)}</span>
          <Stars value={Math.round(avg)} className="text-gold" />
        </div>
        <div className="mt-1 text-[12.5px] text-ink-3">from {rated.length} guest review{rated.length === 1 ? '' : 's'}</div>
      </div>
    </div>
  )
}

/** Masonry of review cards; the second card is set dark to give the wall some rhythm. */
export function Testimonials({ items }: { items: Testimonial[] }) {
  return (
    <div className="mt-14 columns-1 gap-6 md:columns-2 lg:columns-3">
      {items.map((t, i) => {
        const dark = i % 6 === 1
        return (
          <figure
            key={t.id}
            className={cn(
              'group relative mb-6 break-inside-avoid overflow-hidden rounded-[24px] border p-8 transition-all duration-500 hover:-translate-y-1 sm:p-9',
              dark ? 'border-noir bg-noir text-cream shadow-[0_30px_60px_-30px_rgba(0,0,0,0.5)]' : 'border-line bg-surface hover:border-gold/50 hover:shadow-[0_24px_50px_-30px_rgba(122,92,0,0.35)]',
            )}
          >
            <span aria-hidden className={cn('pointer-events-none absolute -top-6 right-5 font-display text-[150px] leading-none select-none', dark ? 'text-gold/25' : 'text-gold/20')}>“</span>
            {t.rating ? <Stars value={t.rating} className="text-gold" /> : null}
            <blockquote className={cn('relative mt-5 font-display text-[20px] leading-[1.45] sm:text-[21px]', dark ? 'text-cream' : 'text-ink')}>{t.quote}</blockquote>
            <figcaption className={cn('mt-8 flex items-center gap-4 border-t pt-6', dark ? 'border-cream/15' : 'border-line')}>
              <Avatar t={t} dark={dark} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">{t.name}</span>
                {t.source && <span className={cn('block text-[12.5px]', dark ? 'text-cream/60' : 'text-ink-3')}>{t.source}</span>}
              </span>
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}
