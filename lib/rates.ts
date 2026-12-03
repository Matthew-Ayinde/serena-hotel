import { dateRange, isWeekend, nightsBetween } from './dates'
import type { DayRule, Promo, RatePlanDef, Season } from './types'

export interface RateBook {
  baseRates: Record<string, number>
  weekendUplift: number
  seasons: Season[]
  dayRules: Record<string, DayRule>
  plans: RatePlanDef[]
}

export const ruleKey = (typeId: string, date: string) => `${typeId}|${date}`

export const seasonFor = (seasons: Season[], date: string) => seasons.find((s) => s.start <= date && s.end >= date)

export const roundTo500 = (n: number) => Math.round(n / 500) * 500

export function planPrice(plans: RatePlanDef[], planId: string, price: number) {
  const plan = plans.find((p) => p.id === planId || p.name === planId)
  if (!plan) return price
  return plan.kind === 'fixed' ? price + plan.value : Math.round(price * (1 + plan.value / 100))
}

export const planName = (plans: RatePlanDef[], planId: string) => plans.find((p) => p.id === planId || p.name === planId)?.name ?? planId

/** Room-only price for one night, with how it was derived. */
export function priceFor(book: RateBook, typeId: string, date: string) {
  const rule = book.dayRules[ruleKey(typeId, date)]
  const season = seasonFor(book.seasons, date)
  const weekend = isWeekend(date)
  const base = book.baseRates[typeId] ?? 0
  const derived = roundTo500(base * (1 + (weekend ? book.weekendUplift : 0)) * (1 + (season?.adjust ?? 0)))
  return {
    price: rule?.price ?? derived,
    derived,
    override: rule?.price !== undefined,
    season,
    weekend,
    stopSell: !!rule?.stopSell,
    minStay: rule?.minStay ?? 1,
  }
}

/** Prices every night of a stay for a rate plan, and checks restrictions. */
export function quoteStay(book: RateBook, typeId: string, checkIn: string, checkOut: string, planId: string, promo?: Promo) {
  const count = Math.max(nightsBetween(checkIn, checkOut), 0)
  const nights = dateRange(checkIn, count).map((date) => {
    const p = priceFor(book, typeId, date)
    return { date, ...p, planPrice: planPrice(book.plans, planId, p.price) }
  })
  const gross = nights.reduce((s, n) => s + n.planPrice, 0)
  const discount = promo ? Math.round((gross * promo.percent) / 100) : 0
  const net = gross - discount
  const closed = nights.filter((n) => n.stopSell).map((n) => n.date)
  const plan = book.plans.find((p) => p.id === planId || p.name === planId)
  const minStay = Math.max(nights[0]?.minStay ?? 1, plan?.minNights ?? 1)
  return {
    nights,
    count,
    gross,
    discount,
    net,
    /** Average nightly rate stored on the reservation. */
    average: count ? Math.round(net / count) : 0,
    varies: new Set(nights.map((n) => n.planPrice)).size > 1,
    closed,
    minStay,
    minStayViolated: count > 0 && count < minStay,
  }
}

export function promoValid(promo: Promo | undefined, today: string) {
  return !!promo && promo.active && promo.validUntil >= today
}
