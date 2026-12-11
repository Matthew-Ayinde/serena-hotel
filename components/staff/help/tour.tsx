'use client'

import { ArrowLeft, ArrowRight, Compass, Sparkles, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, cn } from '@/components/ui'
import { useHotel } from '@/lib/client/store'
import { ROLE_GUIDES } from '@/lib/help'

type Step = { target?: string; title: string; body: string }

/** Steps point at [data-tour] elements in the shell. Steps whose target is hidden (e.g. the sidebar on a phone) are skipped. */
function stepsFor(roleTitle: string, mission: string): Step[] {
  return [
    { title: `Welcome, ${roleTitle.toLowerCase()}`, body: `${mission} This one-minute tour shows you around the console.` },
    { target: 'menu', title: 'Your menu', body: 'Tap here to open every screen your role can use.' },
    { target: 'nav', title: 'Your screens', body: 'Only the screens your role needs are listed. Numbers beside a screen are things waiting for you, like arrivals or dirty rooms.' },
    { target: 'search', title: 'Find anything', body: 'Search guests, booking codes, room numbers, screens and help. Shortcut: ⌘K on Mac or Ctrl K on Windows.' },
    { target: 'status', title: 'Live or offline', body: 'Live means every desk sees changes instantly. If it says Offline, housekeeping and till actions are saved and sent when you reconnect.' },
    { target: 'date', title: 'The business date', body: 'The hotel’s working day. It moves on when the night audit closes the day, not at midnight.' },
    { target: 'help', title: 'Help on every screen', body: 'Stuck? Click here, or press ? on your keyboard, for step-by-step help with the screen you’re on.' },
    { target: 'account', title: 'Your account', body: 'Change your password, see your roster and request leave. Managers set their approval PIN here.' },
    { title: 'You’re all set', body: 'Your role guide in the Help centre has a daily checklist and step-by-step walkthroughs for every task.' },
  ]
}

function visibleTarget(name?: string): HTMLElement | null {
  if (!name) return null
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

type Box = { top: number; left: number; width: number; height: number }
const PAD = 6
const CARD_W = 320

export function Tour({ onClose }: { onClose: () => void }) {
  const user = useHotel((s) => s.user)!
  const router = useRouter()
  const role = ROLE_GUIDES[user.role]
  // Resolve which steps can be shown on this screen size once, when the tour opens.
  const [steps] = useState(() => stepsFor(role.title, role.mission).filter((s) => !s.target || visibleTarget(s.target)))
  const [i, setI] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const step = steps[i]!

  const finish = useCallback(() => {
    try {
      localStorage.setItem(`sh-tour:${user.id}`, 'done')
    } catch {}
    onClose()
  }, [onClose, user.id])

  const measure = useCallback(() => {
    const el = visibleTarget(step.target)
    if (!el) return setBox(null)
    const r = el.getBoundingClientRect()
    setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 })
  }, [step.target])

  useLayoutEffect(() => {
    visibleTarget(step.target)?.scrollIntoView({ block: 'nearest' })
    measure()
  }, [measure, step.target])

  useEffect(() => {
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [measure])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') setI((n) => Math.min(n + 1, steps.length - 1))
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finish, steps.length])

  // Place the card beside the highlighted element, kept inside the viewport.
  const card = useMemo(() => {
    if (!box || typeof window === 'undefined') return null
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = Math.min(CARD_W, vw - 24)
    const right = box.left + box.width + 14
    if (right + w < vw - 12 && box.width < vw / 2) return { left: right, top: Math.min(Math.max(12, box.top), vh - 240) }
    const below = box.top + box.height + 14
    const left = Math.min(Math.max(12, box.left + box.width - w), vw - w - 12)
    if (below + 220 < vh) return { left, top: below }
    return { left, top: Math.max(12, box.top - 234) }
  }, [box])

  const last = i === steps.length - 1
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal aria-label="Console tour">
      {box ? (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl ring-2 ring-gold transition-all duration-300 ease-out"
          style={{ ...box, boxShadow: '0 0 0 9999px rgba(14,13,10,0.62)' }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-[#0e0d0a]/62 backdrop-blur-[2px]" />
      )}
      {/* Blocks clicks on the page underneath while the tour is open. */}
      <div className="absolute inset-0" aria-hidden />
      <div
        key={i}
        className={cn('animate-palette absolute w-[min(320px,calc(100vw-24px))] rounded-2xl border border-line bg-surface p-5 shadow-pop', !card && 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2')}
        style={card ?? undefined}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex size-9 items-center justify-center rounded-xl bg-gold-soft text-gold-ink">{i === 0 ? <Sparkles className="size-[18px]" /> : <Compass className="size-[18px]" />}</span>
          <button type="button" onClick={finish} aria-label="Close tour" className="-mt-1 -mr-1 rounded-md p-1.5 text-ink-3 hover:bg-sunken hover:text-ink">
            <X className="size-4" />
          </button>
        </div>
        <h2 className="mt-3 font-display text-[21px] leading-tight font-medium">{step.title}</h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{step.body}</p>
        <div className="mt-5 flex items-center gap-2">
          <div className="mr-auto flex gap-1" aria-label={`Step ${i + 1} of ${steps.length}`}>
            {steps.map((_, n) => (
              <span key={n} className={cn('h-1.5 rounded-full transition-all', n === i ? 'w-4 bg-gold' : n < i ? 'w-1.5 bg-gold/50' : 'w-1.5 bg-line-strong')} />
            ))}
          </div>
          {i > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setI(i - 1)} aria-label="Previous">
              <ArrowLeft className="size-3.5" />
            </Button>
          )}
          {last ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                finish()
                router.push('/staff/help')
              }}
            >
              Open my guide <ArrowRight className="size-3.5" />
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => setI(i + 1)}>
              {i === 0 ? 'Show me' : 'Next'} <ArrowRight className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Offered once per person per device, the first time they reach the console. */
export function WelcomePrompt({ onStart }: { onStart: () => void }) {
  const user = useHotel((s) => s.user)
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!user) return
    try {
      if (localStorage.getItem(`sh-tour:${user.id}`)) return
    } catch {
      return
    }
    const t = setTimeout(() => setShow(true), 1200)
    return () => clearTimeout(t)
  }, [user])
  if (!show || !user) return null
  const dismiss = () => {
    try {
      localStorage.setItem(`sh-tour:${user.id}`, 'dismissed')
    } catch {}
    setShow(false)
  }
  return (
    <div className="no-print animate-toast fixed right-4 bottom-4 z-[55] w-[min(340px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-line bg-surface shadow-pop" role="status">
      <div className="grain bg-noir px-5 pt-4 pb-3 text-cream">
        <div className="eyebrow text-[10px] text-gold">New here?</div>
        <div className="mt-1 font-display text-[20px] leading-tight">Hello, {user.name.split(' ')[0]}</div>
      </div>
      <div className="p-5 pt-4">
        <p className="text-[13px] leading-relaxed text-ink-2">Take a one-minute tour of the console, then see what your role does and how to do it.</p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="primary"
            className="flex-1"
            onClick={() => {
              setShow(false)
              onStart()
            }}
          >
            <Compass className="size-4" /> Take the tour
          </Button>
          <Button variant="ghost" onClick={dismiss}>
            Not now
          </Button>
        </div>
      </div>
    </div>
  )
}
