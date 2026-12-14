import { bad, body, handle, json, ready } from '@/lib/server/http'
import { abandonCheckout } from '@/lib/server/payments'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

/**
 * Called by the browser when the guest closes Paystack without paying. Releases the room held for
 * that checkout straight away. Paystack is checked first, so a real payment is never dropped.
 */
export const POST = handle(async (req: Request) => {
  await ready()
  const rl = await rateLimit(`abandon:${clientIp(req)}`, 30, 300)
  if (!rl.ok) return bad('Too many requests. Please wait a moment.', 429)
  const { reference } = await body<{ reference?: string }>(req)
  if (!reference || !/^[A-Za-z0-9.=-]{6,100}$/.test(reference)) return bad('Missing payment reference.')
  try {
    return json({ ok: true, ...(await abandonCheckout(reference)) })
  } catch (e) {
    console.error('[paystack] abandon failed:', (e as Error).message)
    return json({ ok: true, status: 'unpaid' })
  }
})
