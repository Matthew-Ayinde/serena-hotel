import { bad, body, handle, json, ready } from '@/lib/server/http'
import { startReservation } from '@/lib/server/payments'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

/** "Reserve now, pay later": holds a room without payment. It is released automatically if not paid in time. */
export const POST = handle(async (req: Request) => {
  await ready()
  const rl = await rateLimit(`reserve:${clientIp(req)}`, 10, 3600)
  if (!rl.ok) return bad('Too many reservations from this connection. Please pay now to book, or call the hotel.', 429)
  const payload = await body(req)
  const g = (payload as { guest?: { email?: string; phone?: string } }).guest
  if (!g?.email || !/^\S+@\S+\.\S+$/.test(g.email)) return bad('Enter a valid email.')
  if ((g.phone ?? '').replace(/\D/g, '').length < 10) return bad('Enter a valid phone number.')
  const r = await startReservation({ ...(payload as object), pay: 'deposit' })
  return r.ok ? json(r) : bad(r.error, r.status ?? 422)
})
