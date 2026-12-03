import { consumeChallenge, signPortal } from '@/lib/server/auth'
import { bad, body, handle, json, ready } from '@/lib/server/http'

export const POST = handle(async (req: Request) => {
  await ready()
  const { challenge, code } = await body<{ challenge?: string; code?: string }>(req)
  if (!challenge || !code) return bad('Enter the 6-digit code.')
  const res = await consumeChallenge(challenge, code, 'portal')
  if (!res.ok) return bad(res.error, 401)
  await signPortal(res.challenge.subject)
  return json({ ok: true })
})
