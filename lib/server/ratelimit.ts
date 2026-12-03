import 'server-only'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { env } from './env'

let redis: Redis | null | undefined
export function getRedis() {
  if (redis !== undefined) return redis
  redis = env.upstash.url && env.upstash.token ? new Redis({ url: env.upstash.url, token: env.upstash.token }) : null
  return redis
}

const limiters = new Map<string, Ratelimit>()
const memory = new Map<string, { count: number; reset: number }>()

/** Sliding-window limit. Uses Upstash when configured, otherwise an in-memory window per instance. */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const r = getRedis()
  if (r) {
    const id = `${limit}/${windowSec}`
    let l = limiters.get(id)
    if (!l) {
      l = new Ratelimit({ redis: r, limiter: Ratelimit.slidingWindow(limit, `${windowSec} s`), prefix: 'serena:rl' })
      limiters.set(id, l)
    }
    try {
      const res = await l.limit(key)
      return { ok: res.success, retryAfter: Math.max(0, Math.ceil((res.reset - Date.now()) / 1000)) }
    } catch (e) {
      console.error('[ratelimit] upstash failed, falling back', e)
    }
  }
  const now = Date.now()
  const entry = memory.get(key)
  if (!entry || entry.reset < now) {
    memory.set(key, { count: 1, reset: now + windowSec * 1000 })
    if (memory.size > 5000) for (const [k, v] of memory) if (v.reset < now) memory.delete(k)
    return { ok: true, retryAfter: 0 }
  }
  entry.count++
  return { ok: entry.count <= limit, retryAfter: Math.ceil((entry.reset - now) / 1000) }
}

export function clientIp(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local'
}
