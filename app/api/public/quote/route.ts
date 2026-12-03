import { nightsBetween } from '@/lib/dates'
import { bad, handle, json } from '@/lib/server/http'
import { publicQuote } from '@/lib/server/public'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

const ISO = /^\d{4}-\d{2}-\d{2}$/

export const GET = handle(async (req: Request) => {
  const url = new URL(req.url)
  const checkIn = url.searchParams.get('in') ?? ''
  const checkOut = url.searchParams.get('out') ?? ''
  if (!ISO.test(checkIn) || !ISO.test(checkOut)) return bad('Choose your dates.')
  const n = nightsBetween(checkIn, checkOut)
  if (n < 1 || n > 60) return bad('Stays can be 1 to 60 nights.')
  const rl = await rateLimit(`quote:${clientIp(req)}`, 120, 60)
  if (!rl.ok) return bad('Too many requests. Please wait a moment.', 429)
  return json({ ok: true, ...(await publicQuote(checkIn, checkOut, url.searchParams.get('promo') ?? undefined)) })
})
