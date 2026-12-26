'use client'
import { PageSearch } from '@/components/page-search'
import { InstallApp } from '@/components/install-app'

import { ArrowLeft, ArrowRight, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Monogram } from '@/components/brand'
import { ThemeToggle } from '@/components/theme'
import { Button, Callout, Field, Input } from '@/components/ui'
import { DEFAULT_HOTEL } from '@/lib/defaults'
import { useHotel } from '@/lib/client/store'
import { ROLE_HOME } from '@/lib/permissions'
import type { Role } from '@/lib/types'

async function post(url: string, body: unknown) {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return await res.json()
  } catch {
    return { ok: false, error: 'Cannot reach the server. Check your connection.' }
  }
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="grid-cols-1 grid min-h-dvh flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-noir p-12 text-cream lg:flex lg:flex-col">
        <svg className="absolute -right-40 -bottom-40 size-[620px] text-gold/[0.09]" viewBox="0 0 600 600" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx="300" cy="300" r={40 + i * 28} fill="none" stroke="currentColor" />
          ))}
        </svg>
        <div className="flex items-center gap-3">
          <Monogram className="size-10 rounded-[10px]" />
          <div className="font-display text-xl">{DEFAULT_HOTEL.name}</div>
        </div>
        <div className="mt-auto max-w-md">
          <div className="gold-rule mb-6" />
          <h2 className="font-display text-[44px] leading-[1.02] font-medium">Every desk, one house.</h2>
          <p className="mt-5 text-[15px] leading-relaxed text-cream/70">
            Reservations, front desk, housekeeping, the restaurant and accounts work from one live record. A change made at one desk appears at every other desk straight away.
          </p>
          <div className="mt-10 flex items-center gap-2 text-xs text-cream/50">
            <ShieldCheck className="size-4 text-gold" /> Signed sessions, email codes for sensitive roles, and a full audit trail.
          </div>
        </div>
      </aside>
      <main className="relative flex flex-col justify-center px-5 py-10 sm:px-12">
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <PageSearch showButton />
          <ThemeToggle className="text-ink" />
        </div>
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Monogram text={DEFAULT_HOTEL.codePrefix} tone="dark" />
            <div className="font-display text-xl">{DEFAULT_HOTEL.name}</div>
          </div>
          {children}
        </div>
        <div className="mx-auto mt-12 flex w-full max-w-sm items-center justify-between text-xs text-ink-3">
          <span>Staff only · activity is logged</span>
          <Link href="/" className="hover:text-ink">
            Hotel website ↗
          </Link>
        </div>
      </main>
    </div>
  )
}

function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  return (
    <div className="flex justify-between gap-2" onPaste={(e) => {
      const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
      if (digits) {
        e.preventDefault()
        onChange(digits)
        refs.current[Math.min(5, digits.length)]?.focus()
      }
    }}>
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          maxLength={1}
          value={value[i] ?? ''}
          autoFocus={i === 0}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '').slice(-1)
            const next = (value.slice(0, i) + d + value.slice(i + 1)).slice(0, 6)
            onChange(next)
            if (d) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i]) refs.current[i - 1]?.focus()
          }}
          className="num h-14 w-full min-w-0 rounded-xl border border-line-strong bg-surface text-center text-xl font-semibold focus:border-gold focus:outline-none focus:ring-3 focus:ring-gold/20"
        />
      ))}
    </div>
  )
}

export function LoginScreen() {
  const router = useRouter()
  const params = useSearchParams()
  const next = params.get('next')
  const [step, setStep] = useState<'password' | 'code' | 'forgot' | 'sent'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState('')
  const [masked, setMasked] = useState('')
  const [devCode, setDevCode] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => d.ok && router.replace(next || ROLE_HOME[d.user.role as Role]))
      .catch(() => undefined)
  }, [router, next])

  const done = (d: { mustChangePassword?: boolean; role: Role }) => {
    useHotel.setState({ status: 'idle' })
    router.replace(d.mustChangePassword ? '/staff/account?force=1' : next && next.startsWith('/staff/') ? next : ROLE_HOME[d.role])
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    if (step === 'password') {
      const d = await post('/api/auth/login', { email, password })
      if (!d.ok) setError(d.error)
      else if (d.step === 'code') {
        setChallenge(d.challenge)
        setMasked(d.email)
        setDevCode(d.devCode)
        setStep('code')
      } else done(d)
    } else if (step === 'code') {
      const d = await post('/api/auth/verify', { challenge, code })
      if (!d.ok) setError(d.error)
      else done(d)
    } else if (step === 'forgot') {
      await post('/api/auth/forgot', { email })
      setStep('sent')
    }
    setBusy(false)
  }

  useEffect(() => {
    if (step === 'code' && code.length === 6 && !busy) submit({ preventDefault() {} } as FormEvent)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  return (
    <Frame>
      <form onSubmit={submit} noValidate>
        {step === 'password' && (
          <>
            <div className="eyebrow text-gold-ink">Staff sign-in</div>
            <h1 className="mt-2 font-display text-[38px] leading-none font-medium">Welcome back</h1>
            <p className="mt-3 text-[13.5px] text-ink-2">Sign in with your work email. Each role sees only the screens it is allowed to use.</p>
            {params.get('idle') && <Callout tone="info" className="mt-5">You were signed out after a period of inactivity.</Callout>}
            <div className="mt-7 space-y-4">
              <Field label="Work email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
                  <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 pl-9" placeholder="name@serenahotelandsuites.ng" autoFocus />
                </div>
              </Field>
              <Field label="Password">
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
                  <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pl-9" />
                </div>
              </Field>
            </div>
          </>
        )}
        {step === 'code' && (
          <>
            <button type="button" onClick={() => setStep('password')} className="mb-6 inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink">
              <ArrowLeft className="size-3.5" /> Back
            </button>
            <KeyRound className="size-7 text-gold-ink" />
            <h1 className="mt-3 font-display text-[34px] leading-none font-medium">Check your email</h1>
            <p className="mt-3 text-[13.5px] text-ink-2">
              We sent a 6-digit code to <span className="font-medium text-ink">{masked}</span>. It expires in 10 minutes.
            </p>
            {devCode && <Callout tone="gold" className="mt-4">Email isn&apos;t configured yet, so here is your code: <b className="num tracking-widest">{devCode}</b></Callout>}
            <div className="mt-7">
              <CodeInput value={code} onChange={setCode} />
            </div>
          </>
        )}
        {step === 'forgot' && (
          <>
            <button type="button" onClick={() => setStep('password')} className="mb-6 inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink">
              <ArrowLeft className="size-3.5" /> Back to sign-in
            </button>
            <h1 className="font-display text-[34px] leading-none font-medium">Reset your password</h1>
            <p className="mt-3 text-[13.5px] text-ink-2">Enter your work email and we&apos;ll send you a link to choose a new password.</p>
            <Field label="Work email" className="mt-6">
              <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" autoFocus />
            </Field>
          </>
        )}
        {step === 'sent' && (
          <>
            <Mail className="size-7 text-gold-ink" />
            <h1 className="mt-3 font-display text-[34px] leading-none font-medium">Check your inbox</h1>
            <p className="mt-3 text-[13.5px] text-ink-2">If an account exists for {email}, a reset link is on its way. It works for 30 minutes.</p>
            <Button className="mt-6" onClick={() => setStep('password')}>
              Back to sign-in
            </Button>
          </>
        )}
        {error && <Callout tone="danger" className="mt-5">{error}</Callout>}
        {step !== 'sent' && (
          <Button type="submit" variant="primary" size="lg" className="mt-6 w-full" loading={busy} disabled={step === 'code' && code.length < 6}>
            {step === 'password' ? 'Sign in' : step === 'code' ? 'Verify and continue' : 'Send reset link'}
            {!busy && <ArrowRight className="size-4" />}
          </Button>
        )}
        {step === 'password' && (
          <button type="button" onClick={() => setStep('forgot')} className="mt-4 w-full text-center text-xs text-ink-3 hover:text-ink">
            Forgot your password?
          </button>
        )}
        {step === 'code' && (
          <button type="button" disabled={busy} onClick={() => { setCode(''); setError(undefined); setStep('password') }} className="mt-4 w-full text-center text-xs text-ink-3 hover:text-ink">
            Didn&apos;t get it? Start again
          </button>
        )}
      </form>
      <div className="mt-5 flex items-center justify-between text-ink-2">
        <InstallApp showStatus />
      </div>
    </Frame>
  )
}

export function ResetScreen() {
  const params = useSearchParams()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== repeat) return setError('The passwords don’t match.')
    setBusy(true)
    const d = await post('/api/auth/reset', { c: params.get('c'), t: params.get('t'), password })
    setBusy(false)
    if (!d.ok) setError(d.error)
    else setDone(true)
  }
  return (
    <Frame>
      {done ? (
        <>
          <ShieldCheck className="size-7 text-ok" />
          <h1 className="mt-3 font-display text-[34px] leading-none font-medium">Password changed</h1>
          <p className="mt-3 text-[13.5px] text-ink-2">You can now sign in with your new password.</p>
          <Button variant="primary" size="lg" className="mt-6 w-full" onClick={() => router.replace('/staff/login')}>
            Go to sign-in
          </Button>
        </>
      ) : (
        <form onSubmit={submit}>
          <h1 className="font-display text-[34px] leading-none font-medium">Choose a new password</h1>
          <p className="mt-3 text-[13.5px] text-ink-2">At least 8 characters, with letters and a number.</p>
          <div className="mt-6 space-y-4">
            <Field label="New password">
              <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
            </Field>
            <Field label="Repeat new password">
              <Input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className="h-11" />
            </Field>
          </div>
          {error && <Callout tone="danger" className="mt-5">{error}</Callout>}
          <Button type="submit" variant="primary" size="lg" className="mt-6 w-full" loading={busy}>
            Save new password
          </Button>
        </form>
      )}
    </Frame>
  )
}
