import { randomBytes } from 'node:crypto'
import { createChallenge, getSettings } from '@/lib/server/auth'
import { env } from '@/lib/server/env'
import { body, handle, json, ready } from '@/lib/server/http'
import { emails, sendMail } from '@/lib/server/mailer'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

export const POST = handle(async (req: Request) => {
  const db = await ready()
  const { email } = await body<{ email?: string }>(req)
  const rl = await rateLimit(`forgot:${clientIp(req)}`, 5, 900)
  if (rl.ok && email) {
    const user = await db.collection('staff').findOne({ email: email.trim().toLowerCase(), active: { $ne: false } })
    if (user) {
      const token = randomBytes(24).toString('base64url')
      const id = await createChallenge('reset', String(user._id), token, 30)
      const settings = await getSettings()
      const link = `${env.siteUrl}/staff/reset?c=${id}&t=${token}`
      await sendMail({ to: user.email as string, ...emails.passwordReset(settings!.hotel, user.name as string, link) })
    }
  }
  // Same answer whether or not the account exists.
  return json({ ok: true })
})
