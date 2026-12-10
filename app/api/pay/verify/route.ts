import { bad, body, handle, json, ready } from '@/lib/server/http'
import { fulfil } from '@/lib/server/payments'
import { PaystackError } from '@/lib/server/paystack'
import { clientIp, rateLimit } from '@/lib/server/ratelimit'

/** Called by the browser after checkout (popup or redirect). Confirms with Paystack, then posts the payment once. */
export const POST = handle(async (req: Request) => {
  await ready()
  const rl = await rateLimit(`verify:${clientIp(req)}`, 60, 300)
  if (!rl.ok) return bad('Too many checks. Please wait a moment.', 429)
  const { reference } = await body<{ reference?: string }>(req)
  if (!reference || !/^[A-Za-z0-9.=-]{6,100}$/.test(reference)) return bad('Missing payment reference.')
  try {
    return json({ ok: true, ...(await fulfil(reference)) })
  } catch (e) {
    if (e instanceof PaystackError) {
      console.error('[paystack] verify failed:', e.message)
      return json({ ok: true, status: 'processing', error: 'We are still confirming your payment with Paystack.' })
    }
    throw e
  }
})
