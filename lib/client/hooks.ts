'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dateRange, nightsBetween } from '../dates'
import { DEFAULT_HOTEL } from '../defaults'
import { canAccess } from '../permissions'
import { DEFAULT_TAXES, folioTotals, type TaxRates } from '../pricing'
import type { RateBook } from '../rates'
import type { Charge, Guest, Payment, Reservation, Role, Room, RoomType, StaffUser } from '../types'
import { query, useHotel } from './store'

export const useUser = () => useHotel((s) => s.user)
export const useSettings = () => useHotel((s) => s.settings)
export const useHotelProfile = () => useHotel((s) => s.settings?.hotel) ?? DEFAULT_HOTEL
export const useToday = () => useHotel((s) => s.settings?.businessDate) ?? ''

export function useTaxes(): TaxRates {
  const s = useSettings()
  return useMemo(() => (s ? { serviceRate: s.serviceRate, vatRate: s.vatRate, levyRate: s.levyRate } : DEFAULT_TAXES), [s])
}

export function useLookups() {
  const guests = useHotel((s) => s.guests)
  const rooms = useHotel((s) => s.rooms)
  const types = useHotel((s) => s.roomTypes)
  const staff = useHotel((s) => s.staff)
  const plans = useHotel((s) => s.settings?.ratePlans)
  return useMemo(() => {
    const guestMap = new Map(guests.map((g) => [g.id, g]))
    const roomMap = new Map(rooms.map((r) => [r.id, r]))
    const typeMap = new Map(types.map((t) => [t.id, t]))
    const staffMap = new Map(staff.map((s) => [s.id, s]))
    return {
      guest: (id: string) => guestMap.get(id) as Guest | undefined,
      room: (id: string | null | undefined) => (id ? roomMap.get(id) : undefined) as Room | undefined,
      roomNo: (id: string | null | undefined) => (id ? (roomMap.get(id)?.number ?? '—') : '—'),
      type: (id: string) => typeMap.get(id) as RoomType | undefined,
      typeName: (id: string) => typeMap.get(id)?.name ?? id,
      guestName: (id: string) => {
        const g = guestMap.get(id)
        return g ? `${g.firstName} ${g.lastName}` : 'Guest'
      },
      plan: (id: string) => plans?.find((p) => p.id === id || p.name === id)?.name ?? id,
      actor: (id: string) => staffMap.get(id)?.name ?? (id === 'system' ? 'System · Night audit' : id === 'web' ? 'Booking engine' : id),
      staffMember: (id: string) => staffMap.get(id) as StaffUser | undefined,
    }
  }, [guests, rooms, types, staff, plans])
}

export function useFolio(resId: string) {
  const allCharges = useHotel((s) => s.charges)
  const allPayments = useHotel((s) => s.payments)
  const taxes = useTaxes()
  return useMemo(() => {
    const charges = allCharges.filter((c) => c.resId === resId).sort((a, b) => a.time.localeCompare(b.time))
    const payments = allPayments.filter((p) => p.resId === resId).sort((a, b) => a.time.localeCompare(b.time))
    return { charges, payments, totals: folioTotals(charges, payments, taxes) }
  }, [allCharges, allPayments, resId, taxes])
}

/** Balance per reservation, for list views. */
export function useBalances() {
  const charges = useHotel((s) => s.charges)
  const payments = useHotel((s) => s.payments)
  const taxes = useTaxes()
  return useMemo(() => {
    const byRes = new Map<string, { charges: Charge[]; payments: Payment[] }>()
    const get = (id: string) => {
      let e = byRes.get(id)
      if (!e) byRes.set(id, (e = { charges: [], payments: [] }))
      return e
    }
    for (const c of charges) get(c.resId).charges.push(c)
    for (const p of payments) get(p.resId).payments.push(p)
    const cache = new Map<string, ReturnType<typeof folioTotals>>()
    return (resId: string) => {
      let t = cache.get(resId)
      if (!t) {
        const e = byRes.get(resId)
        t = folioTotals(e?.charges ?? [], e?.payments ?? [], taxes)
        cache.set(resId, t)
      }
      return t
    }
  }, [charges, payments, taxes])
}

export function useFrontDeskLists() {
  const reservations = useHotel((s) => s.reservations)
  const today = useToday()
  return useMemo(() => {
    const arrivals = reservations.filter((r) => r.checkIn === today && (r.status === 'confirmed' || r.status === 'checked_in'))
    const lateArrivals = reservations.filter((r) => r.checkIn < today && r.status === 'confirmed')
    const departures = reservations.filter((r) => r.checkOut === today && (r.status === 'checked_in' || r.status === 'checked_out') && r.checkIn < today)
    const overdue = reservations.filter((r) => r.checkOut < today && r.status === 'checked_in')
    const inHouse = reservations.filter((r) => r.status === 'checked_in')
    return {
      arrivals,
      lateArrivals,
      departures: [...departures, ...overdue],
      inHouse,
      arrivalsPending: arrivals.filter((r) => r.status === 'confirmed').length,
      departuresPending: departures.filter((r) => r.status === 'checked_in').length + overdue.length,
    }
  }, [reservations, today])
}

/** Nights before the business date with no room charge yet (posted automatically at check-out). */
export function pendingNights(res: Reservation, businessDate: string): string[] {
  const nights = dateRange(res.checkIn, nightsBetween(res.checkIn, res.checkOut)).filter((n) => n < businessDate && !res.postedNights.includes(n))
  if (!nights.length && !res.postedNights.length && res.checkIn >= businessDate) return [res.checkIn]
  return nights
}

export function usePendingRoomCharge(res: Reservation | undefined | null) {
  const today = useToday()
  if (!res || res.status !== 'checked_in') return { nights: [] as string[], amount: 0 }
  const nights = pendingNights(res, today)
  return { nights, amount: nights.length * res.rate }
}

export function useRateBook(): RateBook {
  const types = useHotel((s) => s.roomTypes)
  const weekendUplift = useHotel((s) => s.settings?.weekendUplift ?? 0)
  const seasons = useHotel((s) => s.seasons)
  const dayRules = useHotel((s) => s.dayRules)
  const plans = useHotel((s) => s.settings?.ratePlans)
  return useMemo(() => ({ baseRates: Object.fromEntries(types.map((t) => [t.id, t.rate])), weekendUplift, seasons, dayRules, plans: plans ?? [] }), [types, weekendUplift, seasons, dayRules, plans])
}

export function useCan() {
  const permissions = useHotel((s) => s.settings?.permissions)
  const user = useUser()
  return useCallback((path: string, role?: Role) => (user ? canAccess(permissions, role ?? user.role, path) : false), [permissions, user])
}

export const useSortedTypes = () => {
  const types = useHotel((s) => s.roomTypes)
  return useMemo(() => [...types].sort((a, b) => a.sort - b.sort), [types])
}

export const useSortedRooms = () => {
  const rooms = useHotel((s) => s.rooms)
  return useMemo(() => [...rooms].filter((r) => r.active !== false).sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })), [rooms])
}

/**
 * Fetches a server query and refreshes it whenever live data changes (debounced),
 * so module screens stay current without each one holding a socket.
 */
export function useQuery<T>(params: Record<string, string | number | undefined> | null, opts: { live?: boolean } = { live: true }) {
  const tick = useHotel((s) => s.tick)
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const key = params ? JSON.stringify(params) : null
  const first = useRef(true)
  const request = useRef(0)
  const reload = useCallback(async () => {
    const id = ++request.current
    if (!key) return
    const res = await query<T>(JSON.parse(key))
    if (id !== request.current) return
    if (res.ok) {
      setData(res as T)
      setError(null)
    } else setError(res.error)
    setLoading(false)
  }, [key])
  useEffect(() => {
    setLoading(true)
    first.current = true
    reload()
  }, [reload])
  useEffect(() => {
    if (!opts.live || first.current) {
      first.current = false
      return
    }
    const t = setTimeout(reload, 400)
    return () => clearTimeout(t)
  }, [tick, opts.live, reload])
  return { data, error, loading, reload, setData }
}

export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
