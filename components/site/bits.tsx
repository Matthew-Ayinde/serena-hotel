import Image from '@/components/site/hotel-image'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('eyebrow flex items-center gap-3 text-gold-ink dark:text-gold', className)}><span className="h-px w-8 bg-gold" />{children}</div>
}

export function SectionHeading({ eyebrow, title, body, center, light }: { eyebrow?: string; title: ReactNode; body?: ReactNode; center?: boolean; light?: boolean }) {
  return (
    <div className={cn('max-w-2xl', center && 'mx-auto text-center')}>
      {eyebrow && <Eyebrow className={cn(center && 'justify-center', light && 'text-gold')}>{eyebrow}</Eyebrow>}
      <h2 className={cn('mt-4 font-display text-[38px] leading-[1.05] font-medium tracking-[-0.01em] sm:text-[48px]', light && 'text-cream')}>{title}</h2>
      {body && <p className={cn('mt-5 text-[15.5px] leading-relaxed', light ? 'text-cream/70' : 'text-ink-2')}>{body}</p>}
    </div>
  )
}

export function PageHero({ eyebrow, title, body, image }: { eyebrow: string; title: ReactNode; body?: ReactNode; image: string }) {
  return (
    <section className="relative isolate flex min-h-[58vh] items-end overflow-hidden bg-noir pt-28 pb-14 text-cream sm:min-h-[64vh] sm:pb-20">
      <Image src={image} alt="" fill loading="eager" fetchPriority="high" sizes="100vw" className="-z-10 object-cover opacity-60" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-noir via-noir/40 to-noir/30" />
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <Eyebrow className="text-gold">{eyebrow}</Eyebrow>
        <h1 className="animate-fade-up mt-5 max-w-3xl font-display text-[42px] leading-[1.08] font-normal sm:text-[62px]">{title}</h1>
        {body && <p className="animate-fade-up mt-6 max-w-xl text-[16px] leading-relaxed text-cream/75 [animation-delay:120ms]">{body}</p>}
      </div>
    </section>
  )
}
