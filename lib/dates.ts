import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'

/** The hotel runs on Lagos time (WAT, UTC+1, no daylight saving). */
export const HOTEL_TZ = 'Africa/Lagos'

const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: HOTEL_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const hm = new Intl.DateTimeFormat('en-GB', { timeZone: HOTEL_TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: HOTEL_TZ, hour: '2-digit', hour12: false })

/** Calendar date in Lagos, as YYYY-MM-DD. */
export const todayISO = (d: Date = new Date()) => ymd.format(d)
/** Wall-clock time in Lagos, as HH:mm. */
export const lagosTime = (d: Date = new Date()) => hm.format(d)
export const lagosHour = (d: Date = new Date()) => Number(hourFmt.format(d)) % 24
export const nowISO = () => new Date().toISOString()

export const shift = (iso: string, days: number) => format(addDays(parseISO(iso), days), 'yyyy-MM-dd')

/** Latest business date the hotel may open. A manual close is still required. */
export function businessDateAt(at = new Date()) {
  const date = todayISO(at)
  return lagosHour(at) < 5 ? shift(date, -1) : date
}

export const nightsBetween = (checkIn: string, checkOut: string) =>
  differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn))

export const dateRange = (start: string, count: number) => Array.from({ length: Math.max(0, count) }, (_, i) => shift(start, i))

const valid = (d: Date) => !Number.isNaN(d.getTime())

/** Display helpers never throw: a missing or malformed date (old data, a cleared field) shows as a dash instead of crashing the screen. */
export const fmtDate = (iso: string | null | undefined, pattern = 'd MMM') => {
  const d = iso ? parseISO(iso) : null
  return d && valid(d) ? format(d, pattern) : '—'
}

/** Formats a timestamp in Lagos time. */
export function fmtTime(isoDateTime: string | null | undefined) {
  const d = new Date(isoDateTime ?? '')
  return isoDateTime && valid(d) ? lagosTime(d) : '—'
}

export function fmtDateTime(isoDateTime: string | null | undefined) {
  const d = new Date(isoDateTime ?? '')
  if (!isoDateTime || !valid(d)) return '—'
  return `${format(parseISO(todayISO(d)), 'd MMM')}, ${lagosTime(d)}`
}

/** Date part of a timestamp, in Lagos time. */
export const dateOf = (isoDateTime: string) => todayISO(new Date(isoDateTime))

/** Weekend means Friday and Saturday nights. */
export const isWeekend = (iso: string) => {
  const day = parseISO(iso).getDay()
  return day === 5 || day === 6
}

export const weekday = (iso: string) => parseISO(iso).getDay()
