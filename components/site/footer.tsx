import { Mail, MapPin, Phone } from 'lucide-react'
import Link from 'next/link'
import { Logo } from '@/components/site/logo'
import { NAV } from '@/lib/content'
import type { HotelProfile } from '@/lib/types'

const Social = ({ href, label, d }: { href?: string; label: string; d: string }) =>
  href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="flex size-9 items-center justify-center rounded-full border border-cream/15 text-cream/70 transition-colors hover:border-gold hover:text-gold">
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
        <path d={d} />
      </svg>
    </a>
  ) : null

export function SiteFooter({ hotel }: { hotel: HotelProfile }) {
  const year = 2026
  return (
    <footer className="bg-noir text-cream">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="grid-cols-1 grid gap-12 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
          <div>
            <Link href="/" className="group inline-flex items-center gap-4" aria-label={`${hotel.name} home`}>
              <Logo size={68} alt="" className="rounded-xl shadow-[0_10px_30px_-10px_rgba(239,186,10,0.45)] ring-1 ring-gold/30 transition-transform duration-300 group-hover:-translate-y-0.5" />
              <span className="font-display text-2xl leading-tight">{hotel.name}</span>
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-cream/60">Warm Nigerian hospitality in Okota, Lagos. 150 rooms and suites, fine dining, a spa and event spaces for every occasion.</p>
            <div className="mt-6 flex gap-2">
              <Social href={hotel.social.instagram} label="Instagram" d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 3.4a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8zm0 10.5a4.1 4.1 0 1 1 0-8.2 4.1 4.1 0 0 1 0 8.2zm6.6-10.8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z" />
              <Social href={hotel.social.facebook} label="Facebook" d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0 0 22 12z" />
              <Social href={hotel.social.x} label="X" d="M17.5 3h3.1l-6.8 7.8 8 10.2h-6.3l-4.9-6.4L5 21H1.9l7.3-8.3L1.5 3h6.4l4.4 5.9L17.5 3zm-1.1 16.2h1.7L7.2 4.7H5.4l11 14.5z" />
              <Social href={hotel.social.tripadvisor} label="Tripadvisor" d="M12 6.5c-2.6 0-5 .7-6.9 2H1.5l1.4 1.6a4.9 4.9 0 1 0 7 6.6L12 19l2.1-2.3a4.9 4.9 0 1 0 7-6.6L22.5 8.5h-3.6c-1.9-1.3-4.3-2-6.9-2zm-5.1 3.6a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zm10.2 0a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM12 8.2c1.4 0 2.8.3 4 .8a4.9 4.9 0 0 0-4 4.4A4.9 4.9 0 0 0 8 9c1.2-.5 2.6-.8 4-.8zM6.9 11.6a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zm10.2 0a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z" />
            </div>
          </div>
          <div>
            <div className="eyebrow text-gold/80">Explore</div>
            <ul className="mt-5 space-y-3 text-sm">
              {NAV.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="text-cream/70 transition-colors hover:text-gold">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="eyebrow text-gold/80">Guests</div>
            <ul className="mt-5 space-y-3 text-sm">
              <li><Link href="/book" className="text-cream/70 hover:text-gold">Book a room</Link></li>
              <li><Link href="/manage" className="text-cream/70 hover:text-gold">Manage booking</Link></li>
              <li><Link href="/manage" className="text-cream/70 hover:text-gold">Online check-in</Link></li>
              <li><Link href="/privacy" className="text-cream/70 hover:text-gold">Privacy policy</Link></li>
              <li><Link href="/staff/login" className="text-cream/40 hover:text-gold">Staff sign-in</Link></li>
            </ul>
          </div>
          <div>
            <div className="eyebrow text-gold/80">Visit us</div>
            <ul className="mt-5 space-y-4 text-sm text-cream/70">
              <li className="flex gap-3"><MapPin className="mt-0.5 size-4 shrink-0 text-gold" />{hotel.address}</li>
              <li><a href={`tel:${hotel.phone.replace(/\s/g, '')}`} className="flex gap-3 hover:text-gold"><Phone className="mt-0.5 size-4 shrink-0 text-gold" />{hotel.phone}</a></li>
              <li><a href={`mailto:${hotel.email}`} className="flex gap-3 break-all hover:text-gold"><Mail className="mt-0.5 size-4 shrink-0 text-gold" />{hotel.email}</a></li>
            </ul>
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-cream/10 pt-6 text-xs text-cream/40 sm:flex-row sm:items-center sm:justify-between">
          <span>© {year} {hotel.name}. {hotel.rcNumber}.</span>
          <span>Best rate guaranteed when you book direct · Payments secured by Paystack</span>
        </div>
      </div>
    </footer>
  )
}
