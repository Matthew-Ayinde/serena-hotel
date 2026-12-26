'use client'

import { ArrowUpRight, ChevronRight, CornerDownLeft, Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { cn, type IconType } from '@/components/ui'
import { NAV_GROUPS } from './staff/nav'

export type Hit = { key: string; label: string; sub: string; href: string; icon: IconType; section: string }

const pages = [
  ['Hotel website', '/'],
  ['Rooms', '/rooms'],
  ['Book a room', '/book'],
  ['Manage booking', '/manage'],
  ['Services', '/services'],
  ['About us', '/about'],
  ['Contact', '/contact'],
  ['Policies', '/policies'],
  ['Privacy', '/privacy'],
  ['Staff login', '/staff/login'],
]

export function pageHits(t: string, staff = false): Hit[] {
  const results = pages.filter(([label, href]) =>
    label.toLowerCase().includes(t) || href.startsWith(t) ||
    (href === '/' && 'home'.includes(t)) || (href === '/staff/login' && 'sign in'.includes(t))
  )
  if (!staff && t) {
    for (const { items } of NAV_GROUPS) {
      for (const { label, href } of items) {
        if (href.startsWith(t) || label.toLowerCase().includes(t)) results.push([label, href])
      }
    }
    for (const entry of [['My account', '/staff/account'], ['Help', '/staff/help']]) {
      if (entry[1].startsWith(t) || entry[0].toLowerCase().includes(t)) results.push(entry)
    }
  }
  results.sort((a, b) => Number(b[1] === t) - Number(a[1] === t))
  return results.map(([label, href]) => ({
    key: href, label, href, sub: href, icon: ArrowUpRight,
    section: href.startsWith('/staff') ? 'Staff sign-in' : 'Hotel website',
  }))
}

export function usePageShortcut() {
  const [palette, setPalette] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!e.repeat) setPalette((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return [palette, setPalette] as const
}

export function PageSearch({ showButton = false }: { showButton?: boolean }) {
  const [open, setOpen] = usePageShortcut()
  const [q, setQ] = useState('')
  return <>
    {showButton && <button type="button" onClick={() => setOpen(true)}
      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-ink-2 hover:bg-sunken">
      <Search className="size-4" /> Go to page <kbd className="hidden sm:inline">Ctrl K</kbd>
    </button>}
    {open && <SearchDialog q={q} setQ={setQ} hits={pageHits(q.trim().toLowerCase())}
      onClose={() => setOpen(false)} />}
  </>
}

export function SearchDialog({ q, setQ, hits, onClose, staff = false }: {
  q: string
  setQ: (value: string) => void
  hits: Hit[]
  onClose: () => void
  staff?: boolean
}) {
  const [index, setIndex] = useState(0)
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setQ('')
    setIndex(0)
    const t = setTimeout(() => input.current?.focus(), 10)
    return () => clearTimeout(t)
  }, [setQ])

  useEffect(() => setIndex(0), [q])
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const go = (h: Hit | undefined) => {
    if (!h) return
    router.push(h.href)
    onClose()
  }
  let lastSection = ''
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal aria-label="Search">
      <div className="absolute inset-0 bg-noir/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div className="animate-palette relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-ink-3" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndex((i) => Math.max(0, Math.min(i + 1, hits.length - 1)))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex((i) => Math.max(i - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                go(hits[index])
              } else if (e.key === 'Escape') onClose()
            }}
            placeholder={staff ? "Search guests, bookings, help or page paths" : "Page name or path, e.g. /rooms"}
            aria-label="Search"
            className="h-13 flex-1 bg-transparent text-[14px] placeholder:text-ink-3 focus:outline-none"
          />
          <kbd className="rounded-md border border-line px-1.5 font-mono text-[10px] text-ink-3">Esc</kbd>
        </div>
        <div ref={list} className="scroll-thin max-h-[52vh] overflow-y-auto p-2">
          {hits.length === 0 && <div className="px-3 py-10 text-center text-[13px] text-ink-3">Nothing matches “{q}”.</div>}
          {hits.map((h, i) => {
            const header = h.section !== lastSection ? (lastSection = h.section) : null
            const Icon = h.icon
            return (
              <div key={h.key}>
                {header && <div className="px-3 pt-2.5 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">{header}</div>}
                <button
                  type="button"
                  data-i={i}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => go(h)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors', i === index ? 'bg-sunken' : '')}
                >
                  <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-lg', i === index ? 'bg-gold-soft text-gold-ink' : 'bg-sunken text-ink-3')}>
                    <Icon className="size-4" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{h.label}</span>
                    <span className="block truncate text-xs text-ink-3">{h.sub}</span>
                  </span>
                  {i === index ? <CornerDownLeft className="size-3.5 shrink-0 text-ink-3" /> : <ChevronRight className="size-3.5 shrink-0 text-ink-3/60" />}
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-sunken/60 px-4 py-2 text-[11px] text-ink-3">
          <span><kbd className="font-mono">↑↓</kbd> to move</span>
          <span><kbd className="font-mono">↵</kbd> to open</span>
          <span className="ml-auto">{staff ? "Rooms need 2+ digits" : "Type / for paths"}</span>
        </div>
      </div>
    </div>
  )
}
