import { ready } from '@/lib/server/http'
import { fulfil } from '@/lib/server/payments'
import { validSignature } from '@/lib/server/paystack'

/**
 * Paystack webhook. Set this URL in Paystack → Settings → API Keys & Webhooks:
 *   https://<your-domain>/api/paystack/webhook
 * The signature is checked against the raw body; the payment itself is re-verified with Paystack before posting.
 */
export async function POST(req: Request) {
  const raw = await req.text()
  if (!validSignature(raw, req.headers.get('x-paystack-signature'))) return new Response('Invalid signature', { status: 401 })
  let event: { event?: string; data?: { reference?: string } }
  try {
    event = JSON.parse(raw)
  } catch {
    return new Response('Bad payload', { status: 400 })
  }
  if (event.event === 'charge.success' && event.data?.reference) {
    try {
      await ready()
      const o = await fulfil(event.data.reference)
      // A temporary problem while posting: ask Paystack to retry. Unknown references (another
      // integration on the same account) are acknowledged so Paystack stops retrying.
      if (o.status === 'processing') return new Response('Retry later', { status: 503 })
    } catch (e) {
      console.error('[paystack] webhook', (e as Error).message)
      return new Response('Retry later', { status: 500 })
    }
  }
  return new Response('OK', { status: 200 })
}
