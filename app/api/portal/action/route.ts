import { portalResId } from '@/lib/server/auth'
import { runCommand, WEB_ACTOR } from '@/lib/server/commands'
import { bad, body, handle, json, ready } from '@/lib/server/http'

const ALLOWED = new Set(['portal.cancel', 'portal.changeDates', 'portal.precheckin', 'portal.pay'])

export const POST = handle(async (req: Request) => {
  await ready()
  const resId = await portalResId()
  if (!resId) return bad('Your session has expired. Verify your booking again.', 401)
  const { type, payload } = await body<{ type?: string; payload?: Record<string, unknown> }>(req)
  if (!type || !ALLOWED.has(type)) return bad('Unknown action.')
  const result = await runCommand(WEB_ACTOR, type, { ...(payload ?? {}), resId }, { system: true })
  return json(result, result.ok ? 200 : 422)
})
