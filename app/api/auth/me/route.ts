import { handle, json, requireStaff } from '@/lib/server/http'
import { realtimeEnabled } from '@/lib/server/realtime'

export const GET = handle(async () => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  return json({ ok: true, user: auth.user, realtime: realtimeEnabled(), idleMinutes: auth.settings.security.idleMinutes })
})
