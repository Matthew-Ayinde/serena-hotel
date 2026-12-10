'use client'

import { Menu, Phone, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/site/logo'
import { ThemeToggle } from '@/components/theme'
import { cn } from '@/components/ui'
import { NAV } from '@/lib/content'

export function SiteHeader({ name, phone }: { name: string; phone: string }) {
  const pathname = usePathname()
  const overlay = pathname === '/'
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => setOpen(false), [pathname])
  const light = overlay && !scrolled && !open
  return (
    <header className={cn('fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow,color] duration-300', light ? 'bg-transparent text-white' : 'bg-canvas/92 text-ink shadow-[0_1px_0_var(--line)] backdrop-blur-md')}>
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="group flex min-w-0 items-center gap-3.5" aria-label={`${name} home`}>
          <Logo
            size={46}
            priority
            alt=""
            className={cn('transition-[box-shadow,transform] duration-300 group-hover:-translate-y-px', light ? 'shadow-[0_6px_20px_-6px_rgba(0,0,0,0.55)] ring-1 ring-white/25' : 'shadow-[0_4px_14px_-6px_rgba(122,92,0,0.45)] ring-1 ring-gold/30')}
          />
          <span className="hidden font-display text-[22px] leading-none font-medium tracking-[0.01em] sm:block">{name}</span>
        </Link>
        <nav className="ml-auto hidden items-center gap-7 lg:flex" aria-label="Main">
          {NAV.slice(1).map((n) => (
            <Link key={n.href} href={n.href} className={cn('relative text-[13px] font-medium tracking-wide transition-opacity hover:opacity-100', pathname.startsWith(n.href) ? 'opacity-100' : 'opacity-75')}>
              {n.label}
              {pathname.startsWith(n.href) && <span className="absolute -bottom-1.5 left-0 h-px w-full bg-gold" />}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <a href={`tel:${phone.replace(/\s/g, '')}`} className="hidden items-center gap-1.5 text-[13px] opacity-80 hover:opacity-100 xl:flex">
            <Phone className="size-3.5" /> {phone}
          </a>
          <ThemeToggle />
          <Link href="/manage" className="hidden text-[13px] font-medium opacity-80 hover:opacity-100 md:block">
            Manage booking
          </Link>
          <Link href="/book" className="inline-flex h-10 items-center rounded-full bg-gold px-5 text-[13px] font-semibold text-on-gold transition-colors hover:bg-gold-hover">
            Book now
          </Link>
          <button type="button" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="-mr-2 rounded-lg p-2 lg:hidden">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="animate-toast border-t border-line bg-canvas px-5 pb-6 lg:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cn('border-b border-line py-4 font-display text-2xl', pathname === n.href && 'text-gold-ink')}>
                {n.label}
              </Link>
            ))}
            <Link href="/manage" className="border-b border-line py-4 font-display text-2xl">
              Manage booking
            </Link>
          </nav>
          <a href={`tel:${phone.replace(/\s/g, '')}`} className="mt-5 flex items-center gap-2 text-sm text-ink-2">
            <Phone className="size-4" /> {phone}
          </a>
        </div>
      )}
    </header>
  )
}
