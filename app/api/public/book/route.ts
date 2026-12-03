import { runCommand, WEB_ACTOR } from '@/lib/server/commands'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

export const POST = handle(async (req: Request) => {
  await ready()
  const rl = await rateLimit(`book:${clientIp(req)}`, 6, 600)
  if (!rl.ok) return bad('Too many bookings from this connection. Please call the hotel.', 429)
  const payload = await body(req)
  const g = (payload as { guest?: { email?: string; phone?: string } }).guest
  if (!g?.email || !/^\S+@\S+\.\S+$/.test(g.email)) return bad('Enter a valid email.')
  if ((g.phone ?? '').replace(/\D/g, '').length < 10) return bad('Enter a valid phone number.')
  const result = await runCommand(WEB_ACTOR, 'web.book', payload, { system: true })
  return json(result, result.ok ? 200 : 422)
})
