import { portalResId } from '@/lib/server/auth'
import { bad, body, handle, json, ready } from '@/lib/server/http'
import { startBalanceCheckout } from '@/lib/server/payments'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

/** Starts Paystack checkout for the balance of the booking the guest has verified in the portal. */
export const POST = handle(async (req: Request) => {
  await ready()
  const resId = await portalResId()
  if (!resId) return bad('Your session has expired. Verify your booking again.', 401)
  const rl = await rateLimit(`pay:${clientIp(req)}`, 15, 600)
  if (!rl.ok) return bad('Too many attempts. Please wait a few minutes.', 429)
  const { option } = await body<{ option?: string }>(req).catch(() => ({ option: undefined }))
  const r = await startBalanceCheckout(resId, 'portal', undefined, option === 'deposit' ? 'deposit' : 'full')
  return r.ok ? json(r) : bad(r.error, r.status ?? 422)
})
