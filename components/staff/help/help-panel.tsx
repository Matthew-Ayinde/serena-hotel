'use client'

import { ArrowRight, BookOpen, Compass, Lightbulb, Search, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Modal } from '@/components/modal'
import { Button, IconTile } from '@/components/ui'
import { useHotel } from '@/lib/client/store'
import { GUIDE_BY_KEY, ROLE_GUIDES, guideForPath, searchHelp, type GuideKey, type HelpHit } from '@/lib/help'
import { guideIcon, Rich, TaskCard, useHelpProgress } from './help-kit'
import { Tour, WelcomePrompt } from './tour'

type HelpApi = { openHelp: (key?: GuideKey) => void; startTour: () => void }
const HelpContext = createContext<HelpApi>({ openHelp: () => {}, startTour: () => {} })
export const useHelp = () => useContext(HelpContext)

export function helpHref(hit: Pick<HelpHit, 'guide' | 'task' | 'kind' | 'title'>) {
  if (hit.kind === 'term') return `/staff/help?tab=glossary&q=${encodeURIComponent(hit.title)}`
  if (hit.kind === 'faq') return `/staff/help?tab=faq&q=${encodeURIComponent(hit.title)}`
  const p = new URLSearchParams({ tab: 'guides', guide: hit.guide ?? 'basics' })
  if (hit.task) p.set('task', hit.task)
  return `/staff/help?${p}`
}

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

/** Wraps the staff shell: the help panel, the tour, and the ? shortcut. */
export function HelpProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const user = useHotel((s) => s.user)
  const load = useHelpProgress((s) => s.load)
  const [panel, setPanel] = useState<GuideKey | null>(null)
  const [tour, setTour] = useState(false)

  useEffect(() => {
    if (user) load(user.id)
  }, [user, load])

  useEffect(() => setPanel(null), [pathname])

  const openHelp = useCallback((key?: GuideKey) => setPanel(key ?? guideForPath(location.pathname)), [])
  const startTour = useCallback(() => {
    setPanel(null)
    setTour(true)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return
      if (document.querySelector('[role="dialog"]') && !panel) return
      e.preventDefault()
      setPanel((p) => (p ? null : guideForPath(location.pathname)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel])

  const api = useMemo(() => ({ openHelp, startTour }), [openHelp, startTour])
  return (
    <HelpContext.Provider value={api}>
      {children}
      {panel && <HelpPanel guideKey={panel} onClose={() => setPanel(null)} onTour={startTour} />}
      {tour && <Tour onClose={() => setTour(false)} />}
      {!tour && !user?.mustChangePassword && <WelcomePrompt onStart={startTour} />}
    </HelpContext.Provider>
  )
}

function HelpPanel({ guideKey, onClose, onTour }: { guideKey: GuideKey; onClose: () => void; onTour: () => void }) {
  const user = useHotel((s) => s.user)!
  const router = useRouter()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const guide = GUIDE_BY_KEY[guideKey]
  const role = ROLE_GUIDES[user.role]
  const hits = useMemo(() => searchHelp(q, 10), [q])
  const Icon = guideIcon(guideKey)
  const onRoleFocus = role.focus.includes(guideKey)

  return (
    <Modal
      open
      side
      onClose={onClose}
      title={
        <span className="flex items-center gap-2.5">
          <IconTile icon={Icon} size="sm" />
          <span>
            Help <span className="font-normal text-ink-3">·</span> {guide.title}
          </span>
        </span>
      }
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={onTour}>
            <Compass className="size-4" /> Take the tour
          </Button>
          <Button variant="primary" onClick={() => router.push(`/staff/help?tab=guides&guide=${guideKey}`)}>
            <BookOpen className="size-4" /> Help centre
          </Button>
        </>
      }
    >
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="How do I…? e.g. discount, void, check in"
          aria-label="Search help"
          className="h-10 w-full rounded-[10px] border border-line-strong bg-surface pr-9 pl-9 text-[13px] placeholder:text-ink-3 focus:border-gold focus:ring-3 focus:ring-gold/20 focus:outline-none"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-ink-3 hover:text-ink">
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {q ? (
        <ul className="mt-3 space-y-1">
          {hits.length === 0 && <li className="px-2 py-8 text-center text-[13px] text-ink-3">Nothing matches “{q}”. Try a simpler word.</li>}
          {hits.map((h, i) => (
            <li key={i}>
              <Link href={helpHref(h)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-sunken">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{h.title}</span>
                  <span className="block truncate text-xs text-ink-3">{h.sub}</span>
                </span>
                <ArrowRight className="size-3.5 shrink-0 text-ink-3" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-6 pt-4">
          <p className="text-[13px] leading-relaxed text-ink-2">{guide.summary}</p>

          {guideKey !== 'basics' && onRoleFocus && (
            <div className="rounded-xl border border-gold-line bg-gold-soft px-3.5 py-3 text-[12.5px] text-gold-ink">
              <span className="font-semibold">One of your main screens</span> as {role.title.toLowerCase()}.{' '}
              <Link href="/staff/help" className="font-medium underline underline-offset-2">
                See your full role guide
              </Link>
            </div>
          )}

          <section>
            <h3 className="mb-2 text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">On this screen</h3>
            <ol className="space-y-2">
              {guide.layout.map((l, i) => (
                <li key={l.name} className="flex gap-3 text-[13px]">
                  <span className="num mt-px flex size-5 shrink-0 items-center justify-center rounded-md bg-sunken text-[10.5px] font-semibold text-ink-2">{i + 1}</span>
                  <span>
                    <span className="font-medium">{l.name}</span> <span className="text-ink-2">— {l.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h3 className="mb-2 text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">How to</h3>
            <div className="space-y-2">
              {guide.tasks.map((t) => (
                <TaskCard key={t.id} compact guide={guideKey} task={t} role={user.role} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} />
              ))}
            </div>
          </section>

          {guide.tips.length > 0 && (
            <section>
              <h3 className="mb-2 text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase">Good to know</h3>
              <ul className="space-y-2">
                {guide.tips.map((t) => (
                  <li key={t} className="flex gap-2.5 text-[13px] text-ink-2">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-gold-ink" />
                    <Rich text={t} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="text-center text-xs text-ink-3">
            Press <kbd className="rounded border border-line px-1 font-mono">?</kbd> anywhere to open help
          </p>
        </div>
      )}
    </Modal>
  )
}
