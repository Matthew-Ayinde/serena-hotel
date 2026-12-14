import { HOTEL_TZ } from './dates'
import type { Reservation } from './types'

/**
 * "Reserve now, pay later". A hold is a confirmed booking (so it already counts against
 * inventory everywhere) that is released automatically if it is not secured by payment in time.
 */
export const HOLD_HOURS = 72
/** Below this, there is no point holding the room: the guest should pay now. */
export const MIN_HOLD_HOURS = 6
/** A Paystack checkout started this recently blocks the hold from expiring under the guest. */
export const PAYMENT_GRACE_MS = 30 * 60_000
/** When the "time is running out" reminder goes out. */
export const REMINDER_HOURS = 24
/**
 * How long a "pay now" checkout holds the room while the guest is on Paystack. Matches the payment
 * grace, so a hold is never released while its payment is still allowed to land.
 */
export const CHECKOUT_HOLD_MS = PAYMENT_GRACE_MS

const HOUR = 3_600_000

/** Arrival moment in Lagos (UTC+1, no DST). */
export const arrivalAt = (checkIn: string, checkInTime: string) => new Date(`${checkIn}T${checkInTime || '14:00'}:00+01:00`)

/**
 * When a hold made now would expire: 72 hours from now, or arrival if that is sooner.
 * Null when less than MIN_HOLD_HOURS would remain.
 */
export function holdDeadline(now: number, checkIn: string, checkInTime: string): Date | null {
  const until = Math.min(now + HOLD_HOURS * HOUR, arrivalAt(checkIn, checkInTime).getTime())
  return until - now >= MIN_HOLD_HOURS * HOUR ? new Date(until) : null
}

export const holdActive = (r: Pick<Reservation, 'status' | 'hold'>, now = Date.now()) => r.status === 'confirmed' && !!r.hold && new Date(r.hold.until).getTime() > now
export const holdExpired = (r: Pick<Reservation, 'status' | 'hold'>) => r.status === 'cancelled' && !!r.hold?.expiredAt

/** A hold is secured once at least the deposit (first night incl. taxes) has been paid. */
export const holdSecured = (paid: number, deposit: number) => paid > 0 && paid >= deposit

const deadlineFmt = new Intl.DateTimeFormat('en-GB', { timeZone: HOTEL_TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

/** "Wed 17 Dec, 2:30 pm WAT" in hotel time, whatever the viewer's time zone. */
export function fmtDeadline(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  return `${deadlineFmt.format(d).replace(' at ', ', ').replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`)} WAT`
}

/** "2 days 4 hrs", "5 hrs 12 min", "8 min", or "expired". */
export function timeLeft(until: string | Date, now = Date.now()) {
  const ms = new Date(until).getTime() - now
  if (!(ms > 0)) return 'expired'
  const mins = Math.floor(ms / 60_000)
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  const u = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`
  if (d > 0) return h ? `${u(d, 'day')} ${u(h, 'hr')}` : u(d, 'day')
  if (h > 0) return m ? `${u(h, 'hr')} ${m} min` : u(h, 'hr')
  return `${Math.max(1, m)} min`
}
