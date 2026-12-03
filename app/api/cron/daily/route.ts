import { shift } from '@/lib/dates'
import { getSettings } from '@/lib/server/auth'
import { env } from '@/lib/server/env'
import { bad, handle, json, ready } from '@/lib/server/http'
import { emails, sendMail } from '@/lib/server/mailer'
import { portalUrl } from '@/lib/server/commands/reservations'

/** Vercel Cron (07:00 Lagos): pre-arrival emails for guests arriving in two days, and maintenance reminders. */
export const GET = handle(async (req: Request) => {
  if (!env.cronSecret || req.headers.get('authorization') !== `Bearer ${env.cronSecret}`) return bad('Unauthorized', 401)
  const db = await ready()
  const settings = (await getSettings())!
  const target = shift(settings.businessDate, 2)
  const arrivals = await db.collection('reservations').find({ status: 'confirmed', checkIn: target, preArrivalSent: { $ne: true } }).toArray()
  let sent = 0
  for (const r of arrivals) {
    const g = await db.collection('guests').findOne({ _id: r.guestId })
    if (!g?.email || !/@/.test(g.email as string)) continue
    const res = await sendMail({ to: g.email as string, ...emails.preArrival(settings.hotel, { first: g.firstName as string, code: r.code as string, checkIn: r.checkIn as string, portalUrl: portalUrl(r.code as string) }) })
    if (res.ok) {
      sent++
      await db.collection('reservations').updateOne({ _id: r._id }, { $set: { preArrivalSent: true } })
    }
  }
  const due = (await db.collection('preventive').find({}).toArray()).filter((j) => shift(j.lastDone as string, j.everyDays as number) <= settings.businessDate)
  if (due.length && settings.notifyEmail) {
    await sendMail({ to: settings.notifyEmail, ...emails.hotelAlert(settings.hotel, 'Preventive maintenance due', due.map((j) => [j.title as string, `${j.area} · every ${j.everyDays} days`])) })
  }
  return json({ ok: true, preArrival: sent, maintenanceDue: due.length })
})
