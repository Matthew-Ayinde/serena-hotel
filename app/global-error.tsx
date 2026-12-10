'use client'

import { useEffect } from 'react'

/**
 * Last-resort screen when the root layout itself fails. It replaces the whole document and gets
 * none of the global CSS, so it is styled inline in the hotel's colours.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <html lang="en-NG">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#14120d', color: '#faf8f3', fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif', padding: 24 }}>
        <title>Something went wrong · Serena Hotel and Suites</title>
        <main style={{ maxWidth: 520 }}>
          <p style={{ color: '#EFBA0A', letterSpacing: '0.2em', fontSize: 12, textTransform: 'uppercase', margin: 0 }}>Serena Hotel and Suites</p>
          <h1 style={{ fontFamily: 'Georgia, serif', fontWeight: 400, fontSize: 40, lineHeight: 1.1, margin: '16px 0' }}>Something went wrong.</h1>
          <p style={{ opacity: 0.75, lineHeight: 1.6, margin: '0 0 28px' }}>Please try again. If it keeps happening, call reservations on +234 810 419 0004.</p>
          <button type="button" onClick={() => retry()} style={{ background: '#EFBA0A', color: '#14120d', border: 0, borderRadius: 999, padding: '12px 24px', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>Try again</button>
        </main>
      </body>
    </html>
  )
}
