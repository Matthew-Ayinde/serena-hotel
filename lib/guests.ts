import { nightsBetween } from './dates'
import { folioTotals, type TaxRates } from './pricing'
import type { Charge, Guest, Payment, Reservation, Source } from './types'

export const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10)
export const nameKey = (g: Pick<Guest, 'firstName' | 'lastName'>) => `${g.firstName} ${g.lastName}`.trim().toLowerCase()

/** Profiles that share a phone number or an exact full name. */
export function findDuplicates(guests: Guest[]) {
  const map = new Map<string, string[]>()
  const live = guests.filter((g) => !g.anonymised)
  const byPhone = new Map<string, string[]>()
  const byName = new Map<string, string[]>()
  for (const g of live) {
    const p = phoneKey(g.phone)
    if (p.length === 10) byPhone.set(p, [...(byPhone.get(p) ?? []), g.id])
    const n = nameKey(g)
    byName.set(n, [...(byName.get(n) ?? []), g.id])
  }
  for (const group of [...byPhone.values(), ...byName.values()]) {
    if (group.length < 2) continue
    for (const id of group) {
      const set = new Set(map.get(id) ?? [])
      for (const other of group) if (other !== id) set.add(other)
      map.set(id, [...set])
    }
  }
  return map
}

export interface GuestStats {
  stays: number
  nights: number
  spend: number
  lastStay?: string
  upcoming?: Reservation
  inHouse?: Reservation
  topSource?: Source
}

/** Lifetime figures: imported stays plus everything recorded in this system. */
export function guestStats(guest: Guest, reservations: Reservation[], charges: Charge[], payments: Payment[], rates?: TaxRates): GuestStats {
  const own = reservations.filter((r) => r.guestId === guest.id && r.status !== 'cancelled' && r.status !== 'no_show')
  const completed = own.filter((r) => r.status === 'checked_out')
  const billed = own.filter((r) => r.status !== 'confirmed')
  const spend = billed.reduce(
    (sum, r) => sum + folioTotals(charges.filter((c) => c.resId === r.id), payments.filter((p) => p.resId === r.id), rates).total,
    0,
  )
  const sources = new Map<Source, number>()
  for (const r of own) sources.set(r.source, (sources.get(r.source) ?? 0) + 1)
  return {
    stays: guest.stays + completed.length,
    nights: billed.reduce((s, r) => s + nightsBetween(r.checkIn, r.checkOut), 0),
    spend,
    lastStay: completed.map((r) => r.checkOut).sort().at(-1),
    upcoming: own.filter((r) => r.status === 'confirmed').sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0],
    inHouse: own.find((r) => r.status === 'checked_in'),
    topSource: [...sources.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
  }
}

export function loyaltyTier(points: number) {
  if (points >= 5000) return 'Platinum'
  if (points >= 2000) return 'Gold'
  if (points >= 500) return 'Silver'
  return 'Member'
}
