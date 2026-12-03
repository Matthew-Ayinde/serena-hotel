import { verifyLink } from '@/lib/server/auth'
import { runCommand, WEB_ACTOR } from '@/lib/server/commands'
import { bad, body, handle, json, ready } from '@/lib/server/http'

export const POST = handle(async (req: Request) => {
  await ready()
  const { t, ...ratings } = await body<{ t?: string } & Record<string, unknown>>(req)
  const data = await verifyLink(t ?? '')
  if (!data || data.kind !== 'survey') return bad('This feedback link has expired.', 410)
  const result = await runCommand(WEB_ACTOR, 'web.feedback', { resId: data.resId, ...ratings }, { system: true })
  return json(result, result.ok ? 200 : 422)
})
