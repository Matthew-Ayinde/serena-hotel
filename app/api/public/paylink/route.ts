import { verifyLink } from '@/lib/server/auth'
import { runCommand, WEB_ACTOR } from '@/lib/server/commands'
import { getDb, out } from '@/lib/server/db'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import type { Reservation } from '@/lib/types'

export const GET = handle(async (req: Request) => {
  await ready()
  const token = new URL(req.url).searchParams.get('t') ?? ''
  const data = await verifyLink(token)
  if (!data || data.kind !== 'pay') return bad('This payment link has expired. Ask the hotel for a new one.', 410)
  const db = await getDb()
  const res = out<Reservation>(await db.collection('reservations').findOne({ _id: data.resId as never }))
  if (!res) return bad('Booking not found.', 404)
  const guest = await db.collection('guests').findOne({ _id: res.guestId as never })
  return json({ ok: true, code: res.code, amount: Number(data.amount), first: guest?.firstName, checkIn: res.checkIn, checkOut: res.checkOut })
})

export const POST = handle(async (req: Request) => {
  await ready()
  const { t } = await body<{ t?: string }>(req)
  const data = await verifyLink(t ?? '')
  if (!data || data.kind !== 'pay') return bad('This payment link has expired.', 410)
  const result = await runCommand(WEB_ACTOR, 'portal.pay', { resId: data.resId, amount: Number(data.amount) }, { system: true })
  return json(result, result.ok ? 200 : 422)
})
