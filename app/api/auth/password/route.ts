import { checkPassword, hashPassword, passwordProblem, revokeSessions } from '@/lib/server/auth'
import { getDb, newId } from '@/lib/server/db'
import { bad, body, handle, json, requireStaff } from '@/lib/server/http'

export const POST = handle(async (req: Request) => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  const { current, next } = await body<{ current?: string; next?: string }>(req)
  const db = await getDb()
  const user = await db.collection('staff').findOne({ _id: auth.user.id as never })
  if (!user || !(await checkPassword(current ?? '', user.passwordHash as string))) return bad('Your current password is not correct.', 401)
  const problem = passwordProblem(next ?? '')
  if (problem) return bad(problem)
  if (current === next) return bad('Choose a password different from the current one.')
  await db.collection('staff').updateOne({ _id: auth.user.id as never }, { $set: { passwordHash: await hashPassword(next!), mustChangePassword: false, _u: new Date() } })
  await revokeSessions(auth.user.id, auth.user.sessionId)
  await db.collection('audit').insertOne({ _id: newId('a_') as never, at: new Date().toISOString(), userId: auth.user.id, module: 'Security', action: 'Password changed', detail: `${auth.user.name} changed their password · other sessions signed out` })
  return json({ ok: true })
})
