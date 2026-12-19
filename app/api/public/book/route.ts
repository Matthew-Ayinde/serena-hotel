import { bad, body, handle, json, ready } from '@/lib/server/http'
import { startBookingCheckout } from '@/lib/server/payments'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

/** Starts Paystack checkout for a website booking. The room is held while the guest pays; the booking is confirmed once the payment is verified. */
export const POST = handle(async (req: Request) => {
  await ready()
  const rl = await rateLimit(`book:${clientIp(req)}`, 10, 600)
  if (!rl.ok) return bad('Too many attempts from this connection. Please wait a few minutes or call the hotel.', 429)
  const payload = await body(req)
  const g = (payload as { guest?: { email?: string; phone?: string } }).guest
  if (!g?.email || !/^\S+@\S+\.\S+$/.test(g.email)) return bad('Enter a valid email.')
  if ((g.phone ?? '').replace(/\D/g, '').length < 10) return bad('Enter a valid phone number.')
  const r = await startBookingCheckout(payload)
  return r.ok ? json(r) : bad(r.error, r.status ?? 422)
})
