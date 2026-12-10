import 'server-only'
import { createHmac, randomBytes } from 'node:crypto'
import { safeEqual } from './auth'
import { env } from './env'

/**
 * Paystack REST client. Amounts are in kobo (₦1 = 100 kobo).
 *
 * Modes:
 * - live / test: decided by the secret key prefix (sk_live_ / sk_test_).
 * - simulated:   no key, development only. Payments succeed without Paystack.
 * - off:         no key in production. Online payment is refused.
 */
export type PayMode = 'live' | 'test' | 'simulated' | 'off'

export function payMode(): PayMode {
  const key = env.paystack.secretKey
  if (key.startsWith('sk_live_')) return 'live'
  if (key) return 'test'
  return env.isProd ? 'off' : 'simulated'
}

export class PaystackError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

/** Our own transaction reference. Paystack allows letters, digits, "-", "." and "=". */
export const newReference = () => `srn-${Date.now().toString(36)}-${randomBytes(8).toString('hex')}`

export const toKobo = (naira: number) => Math.round(naira) * 100

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${env.paystack.apiBase}${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.paystack.secretKey}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (e) {
    throw new PaystackError(`Could not reach Paystack: ${(e as Error).message}`)
  }
  const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null
  if (!res.ok || !json?.status) {
    if (res.status === 401) console.error('[paystack] 401: check PAYSTACK_SECRET_KEY')
    throw new PaystackError(json?.message || `Paystack returned HTTP ${res.status}`, res.status)
  }
  return json.data as T
}

export interface InitData {
  authorization_url: string
  access_code: string
  reference: string
}

export function initialize(p: { email: string; amountKobo: number; reference: string; callbackUrl: string; metadata?: Record<string, unknown> }) {
  return call<InitData>('POST', '/transaction/initialize', {
    email: p.email,
    amount: p.amountKobo,
    currency: 'NGN',
    reference: p.reference,
    callback_url: p.callbackUrl,
    metadata: p.metadata,
  })
}

export interface VerifyData {
  status: 'success' | 'failed' | 'abandoned' | 'ongoing' | 'pending' | 'processing' | 'queued' | 'reversed' | string
  reference: string
  amount: number
  currency: string
  channel?: string
  paid_at?: string | null
  gateway_response?: string
}

/** Returns null when Paystack does not know the reference yet. */
export async function verify(reference: string): Promise<VerifyData | null> {
  try {
    return await call<VerifyData>('GET', `/transaction/verify/${encodeURIComponent(reference)}`)
  } catch (e) {
    if (e instanceof PaystackError && (e.status === 400 || e.status === 404)) return null
    throw e
  }
}

export function refund(reference: string, reason: string) {
  return call<{ status: string }>('POST', '/refund', { transaction: reference, merchant_note: reason.slice(0, 200), customer_note: reason.slice(0, 200) })
}

/** Paystack signs webhooks with HMAC-SHA512 of the raw body, keyed by the secret key. */
export function validSignature(rawBody: string, signature: string | null) {
  const key = env.paystack.secretKey
  if (!key || !signature) return false
  const expected = createHmac('sha512', key).update(rawBody).digest('hex')
  return safeEqual(expected, signature.trim().toLowerCase())
}
