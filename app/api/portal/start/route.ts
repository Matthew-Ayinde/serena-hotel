import { createChallenge, getSettings, maskEmail, sixDigits } from '@/lib/server/auth'

import { bad, body, handle, json, ready } from '@/lib/server/http'
import { emails, sendMail } from '@/lib/server/mailer'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

export const POST = handle(async (req: Request) => {
  const db = await ready()
  const { ref, email } = await body<{ ref?: string; email?: string }>(req)
  const rl = await rateLimit(`portal:${clientIp(req)}`, 8, 900)
  if (!rl.ok) return bad('Too many attempts. Please wait a few minutes.', 429)
  if (!ref || !email) return bad('Enter your booking reference and email.')
  const res = await db.collection('reservations').findOne({ code: ref.trim().toUpperCase() })
  const guest = res ? await db.collection('guests').findOne({ _id: res.guestId }) : null
  if (!res || !guest || String(guest.email).toLowerCase() !== email.trim().toLowerCase()) return bad('We could not find a booking with that reference and email.', 404)
  const code = sixDigits()
  const challenge = await createChallenge('portal', String(res._id), code)
  const settings = await getSettings()
  const sent = await sendMail({ to: guest.email as string, ...emails.portalCode(settings!.hotel, guest.firstName as string, code) })
  if (!sent.ok) return bad('We could not send the code. Please call the hotel.', 502)
  return json({ ok: true, challenge, email: maskEmail(guest.email as string), devCode: sent.simulated ? code : undefined })
})
