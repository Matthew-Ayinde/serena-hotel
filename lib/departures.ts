import type { Reservation } from './types'
import { DEFAULT_HOTEL } from './defaults'

export type DepartureStage = 'summary' | 'morning' | 'contact' | 'due' | 'overdue'

export function checkoutClock(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : DEFAULT_HOTEL.checkOutTime
}

/** Use the scheduled date even after midnight, before the next business day opens. */
export function departureStage(date: string, checkout: string, now: number): DepartureStage {
  const deadline = Date.parse(date + 'T' + checkoutClock(checkout) + ':00+01:00')
  if (now >= deadline + 60_000) return 'overdue'
  if (now >= deadline) return 'due'
  if (now >= deadline - 3_600_000) return 'contact'
  if (now >= Date.parse(date + 'T09:00:00+01:00')) return 'morning'
  return 'summary'
}

export function pendingDepartures<T extends Pick<Reservation, 'status' | 'checkOut'>>(stays: T[], day: string) {
  return stays.filter(r => r.status === 'checked_in' && r.checkOut <= day)
    .sort((a, b) => a.checkOut.localeCompare(b.checkOut))
}
