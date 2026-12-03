import { consumeChallenge, createSession } from '@/lib/server/auth'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

export const POST = handle(async (req: Request) => {
  const db = await ready()
  const { challenge, code } = await body<{ challenge?: string; code?: string }>(req)
  if (!challenge || !code) return bad('Enter the 6-digit code.')
  const rl = await rateLimit(`verify:${clientIp(req)}`, 15, 600)
  if (!rl.ok) return bad('Too many attempts. Wait a few minutes.', 429)
  const res = await consumeChallenge(challenge, code, 'login')
  if (!res.ok) return bad(res.error, 401)
  const user = await db.collection('staff').findOne({ _id: res.challenge.subject as never })
  if (!user || user.active === false) return bad('Account not active.', 401)
  await createSession(String(user._id), req.headers.get('user-agent') ?? undefined)
  return json({ ok: true, mustChangePassword: !!user.mustChangePassword, role: user.role })
})
