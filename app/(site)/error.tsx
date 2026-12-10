'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { StatusPage } from '@/components/site/status-page'

/** A crash in one website page keeps the header and footer, and offers a retry. */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <StatusPage
      eyebrow="Something went wrong"
      title="This page didn't load properly."
      body="Please try again. If it keeps happening, call or WhatsApp our reservations team and we'll help you straight away."
      actions={
        <>
          <button type="button" onClick={() => retry()} className="inline-flex h-11 items-center rounded-full bg-gold px-6 text-[14px] font-semibold text-on-gold hover:brightness-95">Try again</button>
          <Link href="/" className="inline-flex h-11 items-center rounded-full border border-line-strong px-6 text-[14px] font-medium hover:border-gold">Back to home</Link>
        </>
      }
    />
  )
}
