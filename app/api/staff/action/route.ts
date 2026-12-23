import { runCommand } from '@/lib/server/commands'
import { bad, body, handle, json, requireStaff } from '@/lib/server/http'

export const POST = handle(async (req: Request) => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  if (auth.user.mustChangePassword) return bad('Choose a new password before continuing.', 403)
  const { type, payload, businessDate } = await body<{ type?: string; payload?: unknown; businessDate?: string }>(req)
  if (!type) return bad('Missing action.')
  const result = await runCommand(auth.user, type, payload, { businessDate })
  return json(result, result.ok ? 200 : 422)
})
