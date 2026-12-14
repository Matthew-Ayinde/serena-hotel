import { nightsBetween } from '@/lib/dates'
import { folioTotals, withTaxes } from '@/lib/pricing'
import { getSettings, portalResId } from '@/lib/server/auth'
import { getDb, out, outAll } from '@/lib/server/db'
import { bad, handle, json, ready } from '@/lib/server/http'
import { sweepHolds } from '@/lib/server/holds'
import { paymentInfo } from '@/lib/server/payments'
import { holdActive, holdExpired } from '@/lib/holds'
import type { Charge, Guest, Payment, Reservation, RoomType, Settings } from '@/lib/types'

export const GET = handle(async () => {
  await ready()
  const resId = await portalResId()
  if (!resId) return bad('Please verify your booking first.', 401)
  await sweepHolds()
  const db = await getDb()
  const settings = (await getSettings()) as Settings
  const res = out<Reservation>(await db.collection('reservations').findOne({ _id: resId as never }, { projection: { signature: 0, idFile: 0 } }))
  if (!res) return bad('Booking not found.', 404)
  const [guest, type, charges, payments, survey] = await Promise.all([
    db.collection('guests').findOne({ _id: res.guestId as never }, { projection: { firstName: 1, lastName: 1, email: 1, phone: 1 } }).then((g) => out<Guest>(g)),
    db.collection('roomTypes').findOne({ _id: res.typeId as never }).then((t) => out<RoomType>(t)),
    db.collection('charges').find({ resId }).toArray().then((d) => outAll<Charge>(d)),
    db.collection('payments').find({ resId }).toArray().then((d) => outAll<Payment>(d)),
    db.collection('surveys').findOne({ resId }),
  ])
  const taxes = { serviceRate: settings.serviceRate, vatRate: settings.vatRate, levyRate: settings.levyRate }
  const t = folioTotals(charges, payments, taxes)
  const nights = nightsBetween(res.checkIn, res.checkOut)
  const projected = res.status === 'confirmed' ? withTaxes(t.net + res.rate * nights, taxes).total : t.total
  const plan = settings.ratePlans.find((p) => p.id === res.ratePlan)?.name ?? res.ratePlan
  return json({
    ok: true,
    hotel: settings.hotel,
    today: settings.businessDate,
    cancellation: settings.cancellation,
    reservation: { ...res, plan, nights, typeName: type?.name, image: type?.image },
    guest,
    charges: charges.filter((c) => !c.void).map((c) => ({ date: c.date, desc: c.desc, amount: c.amount })),
    payments: payments.map((p) => ({ time: p.time, method: p.method, amount: p.amount })),
    totals: { total: projected, paid: t.paid, balance: projected - t.paid },
    hold: res.hold ? { until: res.hold.until, deposit: res.hold.deposit, depositDue: Math.max(0, res.hold.deposit - t.paid), active: holdActive(res), expired: holdExpired(res) } : undefined,
    surveyDone: !!survey,
    checkout: paymentInfo(),
  })
})
