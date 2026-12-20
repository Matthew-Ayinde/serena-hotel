import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FLOWS, GLOSSARY, GUIDE_BY_KEY, ROLE_GUIDES, SCREEN_GUIDES, guideForPath, searchHelp } from '@/lib/help'
import { SCREENS } from '@/lib/permissions'
import { ROLES } from '@/lib/types'

/** Every in-app link the help points at must be a real staff route. */
const routeExists = (href: string) => {
  const seg = href.split('?')[0]!.replace(/^\/staff\/?/, '').split('/')[0]
  return existsSync(`app/staff/(app)/${seg}/page.tsx`) || existsSync(`app/staff/(app)/${seg}/[id]/page.tsx`)
}

describe('help content', () => {
  it('has a guide for every screen and every role', () => {
    for (const s of SCREENS) expect(GUIDE_BY_KEY[s], s).toBeDefined()
    for (const r of ROLES) expect(ROLE_GUIDES[r].role).toBe(r)
  })

  it('links only to real routes and known guides', () => {
    const hrefs = [
      ...SCREEN_GUIDES.map((g) => g.href),
      ...Object.values(ROLE_GUIDES).flatMap((r) => r.routine.flatMap((p) => p.items.map((i) => i.href)).filter(Boolean) as string[]),
      ...FLOWS.flatMap((f) => f.stages.map((s) => s.href)).filter(Boolean) as string[],
    ]
    for (const h of hrefs) expect(routeExists(h), h).toBe(true)
    for (const g of SCREEN_GUIDES) for (const k of g.related) expect(GUIDE_BY_KEY[k], `${g.key} → ${k}`).toBeDefined()
    for (const r of Object.values(ROLE_GUIDES)) for (const k of r.focus) expect(GUIDE_BY_KEY[k], `${r.role} → ${k}`).toBeDefined()
    for (const t of GLOSSARY) if (t.guide) expect(GUIDE_BY_KEY[t.guide], t.term).toBeDefined()
  })

  it('uses unique ids so saved progress never collides', () => {
    const routine = Object.values(ROLE_GUIDES).flatMap((r) => r.routine.flatMap((p) => p.items.map((i) => i.id)))
    expect(new Set(routine).size).toBe(routine.length)
    for (const g of SCREEN_GUIDES) expect(new Set(g.tasks.map((t) => t.id)).size, g.key).toBe(g.tasks.length)
    expect(new Set(SCREEN_GUIDES.map((g) => g.key)).size).toBe(SCREEN_GUIDES.length)
  })

  it('maps paths to their guide', () => {
    expect(guideForPath('/staff/folio/r_123')).toBe('folio')
    expect(guideForPath('/staff/front-desk')).toBe('front-desk')
    expect(guideForPath('/staff/help')).toBe('basics')
  })

  it('finds tasks by plain words', () => {
    expect(searchHelp('discount').some((h) => h.task === 'discount')).toBe(true)
    expect(searchHelp('refund').some((h) => h.task === 'refund')).toBe(false)
    expect(searchHelp('night audit').some((h) => h.task === 'night-audit')).toBe(true)
    expect(searchHelp('check in guest').some((h) => h.guide === 'front-desk' && h.task === 'check-in')).toBe(true)
    expect(searchHelp('')).toEqual([])
  })
})
