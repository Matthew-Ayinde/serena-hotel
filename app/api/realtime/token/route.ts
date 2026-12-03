import { handle, json, requireStaff } from '@/lib/server/http'
import { createTokenRequest } from '@/lib/server/realtime'

export const GET = handle(async () => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  const token = await createTokenRequest(auth.user.id)
  if (!token) return json({ ok: false, error: 'Realtime not configured' }, 404)
  return json(token)
})
