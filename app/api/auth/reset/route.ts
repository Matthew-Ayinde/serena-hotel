import { consumeChallenge, hashPassword, passwordProblem, revokeSessions } from '@/lib/server/auth'
import { newId } from '@/lib/server/db'
import { bad, body, handle, json, ready } from '@/lib/server/http'

export const POST = handle(async (req: Request) => {
  const db = await ready()
  const { c, t, password } = await body<{ c?: string; t?: string; password?: string }>(req)
  if (!c || !t) return bad('This reset link is not valid.')
  const problem = passwordProblem(password ?? '')
  if (problem) return bad(problem)
  const res = await consumeChallenge(c, t, 'reset')
  if (!res.ok) return bad('This reset link has expired. Request a new one.', 401)
  const userId = res.challenge.subject
  await db.collection('staff').updateOne({ _id: userId as never }, { $set: { passwordHash: await hashPassword(password!), mustChangePassword: false, _u: new Date() } })
  await revokeSessions(userId)
  await db.collection('audit').insertOne({ _id: newId('a_') as never, at: new Date().toISOString(), userId, module: 'Security', action: 'Password reset by email', detail: 'All sessions signed out' })
  return json({ ok: true })
})
