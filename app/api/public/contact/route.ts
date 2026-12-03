import { z } from 'zod'
import { getSettings } from '@/lib/server/auth'
import { newId } from '@/lib/server/db'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import { emails, sendMail } from '@/lib/server/mailer'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'
import { env } from '@/lib/server/env'

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  phone: z.string().trim().max(30).optional(),
  subject: z.string().trim().min(2).max(120),
  message: z.string().trim().min(10).max(4000),
  website: z.string().max(0).optional(),
})

export const POST = handle(async (req: Request) => {
  const db = await ready()
  const rl = await rateLimit(`contact:${clientIp(req)}`, 4, 900)
  if (!rl.ok) return bad('You have sent several messages already. Please call us if it is urgent.', 429)
  const parsed = schema.safeParse(await body(req))
  if (!parsed.success) return bad('Please fill in your name, a valid email, a subject and a message of at least 10 characters.')
  const m = parsed.data
  const settings = await getSettings()
  await db.collection('contactMessages').insertOne({ _id: newId('msg_') as never, ...m, at: new Date().toISOString(), ip: clientIp(req) })
  const to = settings?.notifyEmail || env.notifyEmail || settings?.hotel.email || ''
  const sent = await sendMail({ to, ...emails.contactToHotel(settings!.hotel, { name: m.name, email: m.email, phone: m.phone, subject: m.subject, message: m.message }) })
  await sendMail({ to: m.email, ...emails.contactAutoReply(settings!.hotel, m.name.split(' ')[0]!) })
  if (!sent.ok) return bad('Your message was saved, but email delivery failed. We will still see it.', 502)
  return json({ ok: true })
})
