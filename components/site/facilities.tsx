import { CarFront, ConciergeBell, Croissant, Shirt, SquareParking, Wifi } from 'lucide-react'
import { FACILITIES } from '@/lib/content'

const ICONS = { pickup: CarFront, parking: SquareParking, roomService: ConciergeBell, laundry: Shirt, wifi: Wifi, breakfast: Croissant }

/** The six core facilities as a 3 × 2 grid of cards. */
export function Facilities() {
  return (
    <ul className="grid-cols-1 mt-14 grid gap-px overflow-hidden rounded-[24px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
      {FACILITIES.map((f, i) => {
        const Icon = ICONS[f.icon]
        return (
          <li key={f.title} className="group relative bg-surface p-7 transition-colors duration-500 hover:bg-gold-soft/40 sm:p-9">
            <div className="flex items-start justify-between">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-gold-soft text-gold-ink ring-1 ring-gold/25 transition-all duration-500 group-hover:-translate-y-0.5 group-hover:bg-gold group-hover:text-on-gold dark:text-gold dark:group-hover:text-on-gold">
                <Icon className="size-6" strokeWidth={1.6} />
              </span>
              <span className="num text-[11px] tracking-[0.2em] text-ink-3">{String(i + 1).padStart(2, '0')}</span>
            </div>
            <h3 className="mt-7 font-display text-[26px] leading-tight">{f.title}</h3>
            <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">{f.body}</p>
          </li>
        )
      })}
    </ul>
  )
}
