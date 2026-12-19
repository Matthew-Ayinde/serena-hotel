import { handle, json, requireStaff } from '@/lib/server/http'
import { sweepHolds } from '@/lib/server/holds'
import { loadSync } from '@/lib/server/sync'
import { realtimeEnabled } from '@/lib/server/realtime'

export const GET = handle(async (req: Request) => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  await sweepHolds()
  const since = Number(new URL(req.url).searchParams.get('since') ?? 0) || 0
  const data = await loadSync(auth.user.role, auth.settings, since)
  return json({ ok: true, ...data, user: auth.user, realtime: realtimeEnabled() })
})
