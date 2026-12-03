import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import type { Settings, StaffUser } from '../types'
import { currentStaff, getSettings } from './auth'
import { ConfigError, getDb } from './db'
import { ensureSeeded } from './seed'

export const json = (data: unknown, status = 200, headers?: Record<string, string>) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export const bad = (error: string, status = 400) => json({ ok: false, error }, status)

/** Wraps a handler: friendly errors for missing configuration, generic 500 otherwise. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args)
    } catch (e) {
      unstable_rethrow(e)
      if (e instanceof ConfigError) return bad(e.message, 503)
      const msg = String((e as Error)?.message ?? e)
      if (/ECONNREFUSED|ENOTFOUND|Server selection timed out|querySrv|MongoServerSelectionError/i.test(msg)) {
        console.error('[db]', msg)
        return bad('Cannot reach the database. Check MONGODB_URI and that this server’s IP is allowed in MongoDB Atlas.', 503)
      }
      console.error('[api]', e)
      return bad('Something went wrong on the server.', 500)
    }
  }
}

export async function ready() {
  const db = await getDb()
  await ensureSeeded(db)
  return db
}

export async function requireStaff(): Promise<{ user: StaffUser & { sessionId: string }; settings: Settings } | Response> {
  await ready()
  const user = await currentStaff()
  if (!user) return bad('Your session has ended. Please sign in again.', 401)
  const settings = (await getSettings()) as Settings
  return { user, settings }
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T
  } catch {
    return {} as T
  }
}
