import { todayISO } from '@/lib/dates'
import { getSettings } from '@/lib/server/auth'
import { runCommand, SYSTEM_ACTOR } from '@/lib/server/commands'
import { env } from '@/lib/server/env'
import { bad, handle, json, ready } from '@/lib/server/http'

/** Vercel Cron (03:00 Lagos). Closes every business date that is behind the calendar. */
export const GET = handle(async (req: Request) => {
  if (!env.cronSecret || req.headers.get('authorization') !== `Bearer ${env.cronSecret}`) return bad('Unauthorized', 401)
  await ready()
  const runs: unknown[] = []
  for (let i = 0; i < 7; i++) {
    const s = await getSettings()
    if (!s || s.businessDate >= todayISO()) break
    const r = await runCommand(SYSTEM_ACTOR, 'system.nightAudit', {}, { system: true })
    runs.push(r)
    if (!r.ok) break
  }
  return json({ ok: true, runs })
})
