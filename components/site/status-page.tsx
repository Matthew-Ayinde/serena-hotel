import Link from 'next/link'
import type { ReactNode } from 'react'
import { Eyebrow } from './bits'

/** Shared body for the website's 404 and error screens, in the site's own type and colours. */
export function StatusPage({ eyebrow, title, body, actions }: { eyebrow: string; title: ReactNode; body: ReactNode; actions?: ReactNode }) {
  return (
    <section className="mx-auto flex min-h-[70vh] w-full max-w-3xl flex-col justify-center px-5 pt-32 pb-20 sm:px-8">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="mt-5 font-display text-[44px] leading-[1.06] font-normal sm:text-[60px]">{title}</h1>
      <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">{body}</p>
      <div className="mt-9 flex flex-wrap gap-3">
        {actions ?? (
          <>
            <Link href="/" className="inline-flex h-11 items-center rounded-full bg-gold px-6 text-[14px] font-semibold text-on-gold hover:brightness-95">Back to home</Link>
            <Link href="/rooms" className="inline-flex h-11 items-center rounded-full border border-line-strong px-6 text-[14px] font-medium hover:border-gold">See our rooms</Link>
          </>
        )}
      </div>
    </section>
  )
}
