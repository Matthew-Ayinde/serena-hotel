'use client'

/** Browser side of Paystack checkout: open the popup (or redirect), then confirm with our server. */

export type PayMode = 'live' | 'test' | 'simulated' | 'off'

export type CheckoutStart = { ok: true; reference: string; amount: number; mode: PayMode; accessCode?: string; authorizationUrl?: string } | { ok: false; error: string }

export type PayOutcome = {
  ok?: boolean
  status: 'done' | 'refunded' | 'failed' | 'unpaid' | 'processing' | 'unknown'
  kind?: 'booking' | 'balance'
  amount?: number
  result?: Record<string, unknown>
  error?: string
}

type PaystackPopup = {
  resumeTransaction(accessCode: string, callbacks: { onSuccess?: (t: unknown) => void; onCancel?: () => void; onError?: (e: unknown) => void; onLoad?: () => void }): void
}
declare global {
  interface Window {
    PaystackPop?: new () => PaystackPopup
  }
}

const SCRIPT = 'https://js.paystack.co/v2/inline.js'
let loading: Promise<void> | null = null

function loadPaystack(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (window.PaystackPop) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    const timer = setTimeout(() => fail(new Error('Paystack took too long to load')), 12_000)
    const fail = (e: Error) => {
      clearTimeout(timer)
      s.remove()
      loading = null
      reject(e)
    }
    s.onload = () => {
      clearTimeout(timer)
      if (window.PaystackPop) resolve()
      else fail(new Error('Paystack did not initialise'))
    }
    s.onerror = () => fail(new Error('Paystack could not be loaded'))
    document.head.appendChild(s)
  })
  return loading
}

/** Warm the script up before the guest clicks Pay, so the popup opens instantly. */
export function preloadPaystack(mode?: PayMode) {
  if (mode === 'live' || mode === 'test') loadPaystack().catch(() => undefined)
}

export async function postJSON<T>(url: string, body: unknown): Promise<T> {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then((r) => r.json() as Promise<T>)
    .catch(() => ({ ok: false, error: 'Network error. Please check your connection and try again.' }) as T)
}

/**
 * Opens Paystack for a started checkout.
 * Resolves 'paid' (the guest completed payment), 'cancelled' (closed the popup), or 'redirected'
 * (the popup could not load, so the page is moving to Paystack's hosted page and will come back to /pay/return).
 */
export async function openCheckout(c: Extract<CheckoutStart, { ok: true }>): Promise<'paid' | 'cancelled' | 'redirected'> {
  if (c.mode === 'simulated') {
    await new Promise((r) => setTimeout(r, 900))
    return 'paid'
  }
  const redirect = () => {
    if (!c.authorizationUrl) throw new Error('Paystack is unavailable. Please try again.')
    window.location.assign(c.authorizationUrl)
    return 'redirected' as const
  }
  if (!c.accessCode) return redirect()
  try {
    await loadPaystack()
  } catch {
    return redirect()
  }
  const safeRedirect = () => {
    try {
      return redirect()
    } catch {
      return 'cancelled' as const
    }
  }
  return new Promise((resolve) => {
    let settled = false
    const done = (v: 'paid' | 'cancelled' | 'redirected') => {
      if (!settled) {
        settled = true
        resolve(v)
      }
    }
    try {
      new window.PaystackPop!().resumeTransaction(c.accessCode!, {
        onSuccess: () => done('paid'),
        onCancel: () => done('cancelled'),
        onError: () => done(safeRedirect()),
      })
    } catch {
      done(safeRedirect())
    }
  })
}

/** Tells our server the guest closed Paystack without paying, so the room held for them is released. */
export function abandonPayment(reference: string) {
  return postJSON<{ ok: boolean }>('/api/pay/abandon', { reference }).catch(() => undefined)
}

/**
 * Asks our server to confirm the payment with Paystack. Retries for up to ~40s while Paystack
 * is still settling or the booking is being created. 'unpaid' right after a popup success is retried too.
 */
export async function confirmPayment(reference: string, opts: { attempts?: number } = {}): Promise<PayOutcome> {
  const attempts = opts.attempts ?? 14
  let last: PayOutcome = { status: 'processing' }
  for (let i = 0; i < attempts; i++) {
    const r = await postJSON<PayOutcome & { ok: boolean }>('/api/pay/verify', { reference })
    if (r.ok === false) last = { status: 'processing', error: r.error }
    else {
      last = r
      if (r.status === 'done' || r.status === 'refunded' || r.status === 'failed' || r.status === 'unknown') return r
    }
    await new Promise((res) => setTimeout(res, Math.min(1000 + i * 500, 4000)))
  }
  return last
}
