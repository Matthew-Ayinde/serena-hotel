import { checkPassword, createChallenge, createSession, getSettings, maskEmail, sixDigits } from '@/lib/server/auth'
import { emails, sendMail } from '@/lib/server/mailer'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'


export const POST = handle(async (req: Request) => {
  const db = await ready()
  const { email, password } = await body<{ email?: string; password?: string }>(req)
  if (!email || !password) return bad('Enter your email and password.')
  const ip = clientIp(req)
  const rl = await rateLimit(`login:${ip}:${email.toLowerCase()}`, 8, 600)
  if (!rl.ok) return bad(`Too many attempts. Try again in ${Math.ceil(rl.retryAfter / 60)} minutes.`, 429)
  const user = await db.collection('staff').findOne({ email: email.trim().toLowerCase() })
  const ok = user && user.active !== false && (await checkPassword(password, user.passwordHash as string))
  if (!ok) return bad('That email and password don’t match an active account.', 401)
  const settings = await getSettings()
  const needsCode = settings?.security.twoFactorRoles.includes(user.role)
  if (needsCode) {
    const code = sixDigits()
    const challenge = await createChallenge('login', String(user._id), code)
    const mail = emails.loginCode(settings!.hotel, user.name as string, code)
    const sent = await sendMail({ to: user.email as string, ...mail })
    if (!sent.ok) return bad('We could not send your sign-in code. Check the email settings, or ask the GM.', 502)
    return json({ ok: true, step: 'code', challenge, email: maskEmail(user.email as string), devCode: sent.simulated ? code : undefined })
  }
  await createSession(String(user._id), req.headers.get('user-agent') ?? undefined)
  return json({ ok: true, step: 'done', mustChangePassword: !!user.mustChangePassword, role: user.role })
})
