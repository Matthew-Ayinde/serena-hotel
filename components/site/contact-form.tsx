'use client'

import { CheckCircle2, Send } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Callout, Field, Input, Select, Textarea } from '@/components/ui'

const SUBJECTS = ['Room reservation', 'Event enquiry', 'Restaurant booking', 'Spa appointment', 'Feedback', 'Something else']

export function ContactForm() {
  const params = useSearchParams()
  const pre = params.get('subject')
  const [f, setF] = useState({ name: '', email: '', phone: '', subject: pre && SUBJECTS.includes(pre) ? pre : SUBJECTS[0]!, message: '', website: '' })
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string>()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setState('sending')
    setError(undefined)
    try {
      const res = await fetch('/api/public/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
      const d = await res.json()
      if (!d.ok) {
        setError(d.error)
        setState('idle')
      } else setState('sent')
    } catch {
      setError('We could not send your message. Please call us instead.')
      setState('idle')
    }
  }
  if (state === 'sent')
    return (
      <div className="rounded-[24px] border border-line bg-surface p-10 text-center">
        <CheckCircle2 className="mx-auto size-10 text-ok" />
        <h2 className="mt-4 font-display text-[32px]">Thank you, {f.name.split(' ')[0]}.</h2>
        <p className="mt-2 text-[15px] text-ink-2">Your message is with our team. We have sent a copy to {f.email} and will reply within a few hours.</p>
      </div>
    )
  return (
    <form onSubmit={submit} className="rounded-[24px] border border-line bg-surface p-6 sm:p-8">
      <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
        <Field label="Your name">
          <Input required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="h-11" />
        </Field>
        <Field label="Email">
          <Input required type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="h-11" />
        </Field>
        <Field label="Phone (optional)">
          <Input type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="h-11" />
        </Field>
        <Field label="Subject">
          <Select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className="h-11">
            {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Message" className="mt-4">
        <Textarea required minLength={10} rows={6} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Tell us your dates, the number of guests, or anything we can help with." />
      </Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} className="hidden" aria-hidden />
      {error && <Callout tone="danger" className="mt-4">{error}</Callout>}
      <button type="submit" disabled={state === 'sending'} className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-gold px-7 text-[14px] font-semibold text-on-gold hover:bg-gold-hover disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Send message'} <Send className="size-4" />
      </button>
      <p className="mt-3 text-xs text-ink-3">We use your details only to reply to you. See our privacy policy.</p>
    </form>
  )
}
