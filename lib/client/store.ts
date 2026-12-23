'use client'

import { businessDateAt } from '../dates'
import { create } from 'zustand'
import type { DayRule, Settings, StaffUser, WorkingSet } from '../types'

export type Result<T = Record<string, unknown>> = ({ ok: true; queued?: boolean } & T) | { ok: false; error: string }

/** Actions that may be queued while offline and replayed when the connection returns. */
const OFFLINE_OK = new Set(['task.start', 'task.complete', 'pos.save', 'room.setHk', 'maintenance.report', 'entity.save'])
const QUEUE_KEY = 'sh-offline-queue'

interface Queued {
  id: string
  type: string
  payload: unknown
  businessDate?: string
  at: number
}

type Lists = Omit<WorkingSet, 'settings' | 'dayRules' | 'counters'>
const LIST_KEYS: (keyof Lists)[] = [
  'roomTypes', 'rooms', 'reservations', 'guests', 'charges', 'payments', 'tasks', 'tickets', 'menu', 'staff', 'seasons', 'promos',
  'requests', 'maintenance', 'groups', 'waitlist', 'services', 'serviceBookings',
]

const EMPTY: Lists = Object.fromEntries(LIST_KEYS.map((k) => [k, []])) as unknown as Lists

export interface HotelState extends Lists {
  settings: Settings | null
  dayRules: Record<string, DayRule>
  counters: WorkingSet['counters']
  user: (StaffUser & { sessionId?: string }) | null
  status: 'idle' | 'loading' | 'ready' | 'signed-out' | 'error'
  error?: string
  clockOffset: number
  lastSync: number
  /** Bumped whenever new data arrives, so screens with their own queries can refresh. */
  tick: number
  online: boolean
  realtime: boolean
  queue: Queued[]
  load(): Promise<void>
  sync(): Promise<void>
  run<T = Record<string, unknown>>(type: string, payload?: unknown): Promise<Result<T>>
  acknowledgeOffline(id: string): void
  flushQueue(): Promise<void>
  setOnline(v: boolean): void
  signOut(): Promise<void>
}

const readQueue = (userId: string): Queued[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY + ':' + userId) ?? '[]')
  } catch {
    return []
  }
}
const writeQueue = (userId: string, q: Queued[]) => {
  try {
    localStorage.setItem(QUEUE_KEY + ':' + userId, JSON.stringify(q))
  } catch {}
}

function mergeList<T extends { id: string }>(current: T[], incoming: T[] | undefined, removed: Set<string>) {
  if (!incoming?.length && !removed.size) return current
  const map = new Map(current.map((d) => [d.id, d]))
  for (const d of incoming ?? []) map.set(d.id, d)
  for (const id of removed) map.delete(id)
  return [...map.values()]
}

let syncing: Promise<void> | null = null
let again = false

export const useHotel = create<HotelState>((set, get) => ({
  ...EMPTY,
  settings: null,
  dayRules: {},
  counters: { reservation: 0, check: 0, invoice: 0 },
  user: null,
  status: 'idle',
  clockOffset: 0,
  lastSync: 0,
  tick: 0,
  online: true,
  realtime: false,
  queue: [],

  async load() {
    set({ status: 'loading', queue: [] })
    try {
      const res = await fetch('/api/staff/sync?since=0', { cache: 'no-store' })
      if (res.status === 401) return set({ status: 'signed-out', user: null })
      const data = await res.json()
      if (!data.ok) return set({ status: 'error', error: data.error })
      const lists = Object.fromEntries(LIST_KEYS.map((k) => [k, data.data[k] ?? []])) as unknown as Lists
      const rules = Object.fromEntries(((data.data.dayRules ?? []) as ({ id: string } & DayRule)[]).map(({ id, ...r }) => [id, { price: r.price, stopSell: r.stopSell, minStay: r.minStay }]))
      set({ ...lists, queue: readQueue(data.user.id), dayRules: rules, settings: data.settings, counters: data.counters, user: data.user, clockOffset: data.serverTime - Date.now(), lastSync: data.serverTime, status: 'ready', tick: get().tick + 1, error: undefined, realtime: !!data.realtime })
      if (get().queue.length) get().flushQueue()
    } catch {
      set({ status: 'error', error: 'Cannot reach the server. Check your connection.' })
    }
  },

  async sync() {
    if (get().status !== 'ready') return
    if (syncing) {
      again = true
      return syncing
    }
    syncing = (async () => {
      try {
        const res = await fetch(`/api/staff/sync?since=${get().lastSync}`, { cache: 'no-store' })
        if (res.status === 401) {
          set({ status: 'signed-out', user: null })
          return
        }
        const data = await res.json()
        if (!data.ok) return
        if (data.user.id !== get().user?.id || data.user.role !== get().user?.role || data.settings.businessDate !== get().settings?.businessDate) return get().load()
        const removed = new Map<string, Set<string>>()
        for (const t of data.tombstones as { coll: string; id: string }[]) {
          if (!removed.has(t.coll)) removed.set(t.coll, new Set())
          removed.get(t.coll)!.add(t.id)
        }
        const s = get()
        const patch: Partial<HotelState> = {}
        let changed = false
        for (const k of LIST_KEYS) {
          const inc = data.data[k] as { id: string }[] | undefined
          const rem = removed.get(k) ?? new Set<string>()
          if (inc?.length || rem.size) {
            ;(patch as Record<string, unknown>)[k] = mergeList(s[k] as { id: string }[], inc, rem)
            changed = true
          }
        }
        const incRules = data.data.dayRules as ({ id: string } & DayRule)[] | undefined
        const remRules = removed.get('dayRules')
        if (incRules?.length || remRules?.size) {
          const rules = { ...s.dayRules }
          for (const { id, ...r } of incRules ?? []) rules[id] = { price: r.price, stopSell: r.stopSell, minStay: r.minStay }
          for (const id of remRules ?? []) delete rules[id]
          patch.dayRules = rules
          changed = true
        }
        const settingsChanged = JSON.stringify(data.settings) !== JSON.stringify(s.settings)
        if (settingsChanged) patch.settings = data.settings
        set({ ...patch, counters: data.counters, user: data.user, clockOffset: data.serverTime - Date.now(), lastSync: data.serverTime, online: true, tick: changed || settingsChanged ? s.tick + 1 : s.tick })
      } catch {
        set({ online: navigator.onLine })
      }
    })().finally(() => {
      syncing = null
      if (again) {
        again = false
        get().sync()
      }
    })
    return syncing
  },

  async run(type, payload) {
    const userId = get().user?.id
    const businessDate = get().settings?.businessDate
    try {
      const res = await fetch('/api/staff/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, payload, businessDate }) })
      if (res.status === 401) {
        set({ status: 'signed-out', user: null })
        return { ok: false, error: 'Your session has ended. Please sign in again.' }
      }
      const data = await res.json()
      if (data.ok || /night audit required|business day changed/i.test(data.error ?? '')) {
        await get().sync()
        set({ tick: get().tick + 1 })
      }
      return data
    } catch {
      if (userId && get().user?.id === userId && OFFLINE_OK.has(type)) {
        const q = [...get().queue, { id: `${Date.now()}-${Math.random()}`, type, payload, businessDate, at: Date.now() + get().clockOffset }]
        writeQueue(userId, q)
        set({ queue: q, online: false })
        return { ok: true, queued: true } as unknown as Result<never>
      }
      set({ online: false })
      return { ok: false, error: 'You are offline. This action needs a connection.' }
    }
  },

  acknowledgeOffline(id) {
    const userId = get().user?.id
    if (!userId) return
    const queue = get().queue.filter(item => item.id !== id)
    writeQueue(userId, queue)
    set({ queue })
  },

  async flushQueue() {
    const q = get().queue
    const userId = get().user?.id
    const day = get().settings?.businessDate
    if (!q.length || !userId || !day || day < businessDateAt(new Date(Date.now() + get().clockOffset))) return
    const remaining: Queued[] = []
    for (const [index, item] of q.entries()) {
      if (get().user?.id !== userId) return
      try {
        const businessDate = item.businessDate ?? businessDateAt(new Date(item.at))
        if (businessDate !== get().settings?.businessDate) {
          remaining.push(item)
          continue
        }
        const res = await fetch('/api/staff/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: item.type, payload: item.payload, businessDate }) })
        const data = await res.json().catch(() => ({ ok: false }))
        if (!data.ok && (res.status >= 500 || /night audit|business day/i.test(data.error ?? ''))) remaining.push(item)
      } catch {
        remaining.push(...q.slice(index))
        break
      }
    }
    if (get().user?.id !== userId) return
    const queue = get().queue.filter(item => !q.includes(item) || remaining.includes(item))
    writeQueue(userId, queue)
    set({ queue })
    await get().sync()
  },

  setOnline(v) {
    set({ online: v })
    if (v) get().flushQueue()
  },

  async signOut() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    set({ ...EMPTY, queue: [], settings: null, dayRules: {}, user: null, status: 'signed-out', lastSync: 0 })
  },
}))

export async function query<T = Record<string, unknown>>(params: Record<string, string | number | undefined>): Promise<({ ok: true } & T) | { ok: false; error: string }> {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString()
  try {
    const res = await fetch(`/api/staff/query?${qs}`, { cache: 'no-store' })
    if (res.status === 401) useHotel.setState({ status: 'signed-out', user: null })
    return await res.json()
  } catch {
    return { ok: false, error: 'You are offline.' }
  }
}

export async function upload(dataUrl: string, folder: string): Promise<Result<{ url: string }>> {
  try {
    const res = await fetch('/api/staff/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl, folder }) })
    return await res.json()
  } catch {
    return { ok: false, error: 'Upload failed. Check your connection.' }
  }
}

/** Reads an image file, scales it down in the browser and returns a JPEG data URL (keeps uploads small on slow networks). */
export function compressImage(file: File, max = 1600, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image.'))
    }
    img.src = url
  })
}
