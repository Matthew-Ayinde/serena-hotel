import 'server-only'
import { dateRange, nightsBetween } from '../dates'
import { quoteStay, promoValid } from '../rates'
import type { DayRule, Promo, Reservation, RoomType, Season, Settings } from '../types'
import { getSettings } from './auth'
import { outAll } from './db'
import { sweepHolds } from './holds'
import { ready } from './http'
import { WEB_EXTRAS, webExtraPrices } from './commands/portal'

/** Hotel details safe to show on the public site. */
export async function publicInfo() {
  const db = await ready()
  const settings = (await getSettings()) as Settings
  const types = outAll<RoomType>(await db.collection('roomTypes').find({}).sort({ sort: 1 }).toArray())
  const prices = await webExtraPrices({ tx: { get: async (c: string, id: string) => (await db.collection(c).findOne({ _id: id as never })) as never } as never, settings })
  return {
    hotel: settings.hotel,
    today: settings.businessDate,
    taxes: { serviceRate: settings.serviceRate, vatRate: settings.vatRate, levyRate: settings.levyRate },
    cancellation: settings.cancellation,
    plans: settings.ratePlans.filter((p) => p.online),
    roomTypes: types,
    extras: Object.entries(WEB_EXTRAS).map(([id, e]) => ({ id, label: e.label, note: e.note, price: prices[id as keyof typeof prices] })),
  }
}

/** Live availability and prices for every room type over a stay. */
export async function publicQuote(checkIn: string, checkOut: string, promoCode?: string) {
  const db = await ready()
  await sweepHolds()
  const settings = (await getSettings()) as Settings
  const [types, seasons, rules, rooms, overlapping] = await Promise.all([
    db.collection('roomTypes').find({}).sort({ sort: 1 }).toArray().then((d) => outAll<RoomType>(d)),
    db.collection('seasons').find({}).toArray().then((d) => outAll<Season>(d)),
    db.collection('dayRules').find({ date: { $gte: checkIn, $lt: checkOut } }).toArray().then((d) => outAll<DayRule & { id: string }>(d)),
    db.collection('rooms').find({ active: { $ne: false }, hk: { $ne: 'ooo' } }, { projection: { typeId: 1 } }).toArray(),
    db.collection('reservations').find({ status: { $in: ['confirmed', 'checked_in'] }, checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } }, { projection: { typeId: 1, checkIn: 1, checkOut: 1 } }).toArray().then((d) => outAll<Reservation>(d)),
  ])
  let promo: Promo | undefined
  let promoError: string | undefined
  if (promoCode) {
    const doc = await db.collection('promos').findOne({ _id: promoCode.trim().toUpperCase() as never })
    if (!doc) promoError = "This code is invalid."
    else if (!promoValid(doc as unknown as Promo, settings.businessDate)) promoError = (doc as unknown as Promo).active ? 'This code has expired.' : "This code isn't available right now."
    else promo = doc as unknown as Promo
  }
  const book = {
    baseRates: Object.fromEntries(types.map((t) => [t.id, t.rate])),
    weekendUplift: settings.weekendUplift,
    seasons,
    dayRules: Object.fromEntries(rules.map(({ id, ...r }) => [id, r])),
    plans: settings.ratePlans,
  }
  const nights = dateRange(checkIn, Math.max(1, nightsBetween(checkIn, checkOut)))
  return {
    promo: promo ? { code: promo.code, percent: promo.percent } : undefined,
    promoError,
    types: types.map((t) => {
      const sellable = rooms.filter((r) => r.typeId === t.id).length
      const ofType = overlapping.filter((r) => r.typeId === t.id)
      const left = Math.min(...nights.map((n) => sellable - ofType.filter((r) => r.checkIn <= n && r.checkOut > n).length))
      const plans = settings.ratePlans.filter((p) => p.online).map((p) => {
        const q = quoteStay(book, t.id, checkIn, checkOut, p.id, promo)
        return { id: p.id, name: p.name, description: p.description, minNights: p.minNights, gross: q.gross, discount: q.discount, net: q.net, average: q.average, varies: q.varies, nights: q.nights.map((n) => ({ date: n.date, price: n.planPrice, season: n.season?.name, weekend: n.weekend })) }
      })
      const base = quoteStay(book, t.id, checkIn, checkOut, 'RO')
      return { id: t.id, left: Math.max(0, left), closed: base.closed, minStay: base.minStay, minStayViolated: base.minStayViolated, plans }
    }),
  }
}
