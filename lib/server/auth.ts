import 'server-only'
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import type { Settings, StaffUser } from '../types'
import { getDb, newId, out } from './db'
import { env } from './env'

export const SESSION_COOKIE = 'sh_session'
export const PORTAL_COOKIE = 'sh_portal'

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10)
export const checkPassword = (pw: string, hash?: string) => (hash ? bcrypt.compare(pw, hash) : Promise.resolve(false))

export function passwordProblem(pw: string) {
  if (pw.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.'
  return null
}

export const sixDigits = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

export async function getSettings(): Promise<Settings | null> {
  const db = await getDb()
  const doc = await db.collection('settings').findOne({ _id: 'main' as never })
  if (!doc) return null
  const { _id, _u, ...rest } = doc
  void _id
  void _u
  return rest as unknown as Settings
}

/* ── Staff sessions ───────────────────────────────────────────────────────── */

export interface SessionDoc {
  _id: string
  userId: string
  createdAt: Date
  lastSeen: Date
  expiresAt: Date
  idleMinutes: number
  ua?: string
}

export async function createSession(userId: string, ua?: string) {
  const db = await getDb()
  const settings = await getSettings()
  const hours = settings?.security.sessionHours ?? 12
  const idle = settings?.security.idleMinutes ?? 30
  const token = randomBytes(32).toString('base64url')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + hours * 3_600_000)
  await db.collection<SessionDoc>('sessions').insertOne({ _id: sha(token), userId, createdAt: now, lastSeen: now, expiresAt, idleMinutes: idle, ua: ua?.slice(0, 200) })
  await db.collection('staff').updateOne({ _id: userId as never }, { $set: { lastLoginAt: now.toISOString(), _u: now } })
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: env.isProd, sameSite: 'lax', path: '/', expires: expiresAt })
}

export async function destroySession() {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (token) {
    const db = await getDb()
    await db.collection('sessions').deleteOne({ _id: sha(token) as never })
  }
  jar.delete(SESSION_COOKIE)
}

export type StaffDoc = StaffUser & { passwordHash?: string; pinHash?: string }

/** The signed-in staff member, or null. Enforces absolute expiry and idle timeout. */
export async function currentStaff(): Promise<(StaffUser & { sessionId: string }) | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  const db = await getDb()
  const id = sha(token)
  const s = await db.collection<SessionDoc>('sessions').findOne({ _id: id })
  const now = Date.now()
  if (!s || s.expiresAt.getTime() < now || s.lastSeen.getTime() + s.idleMinutes * 60_000 < now) {
    if (s) await db.collection('sessions').deleteOne({ _id: id as never })
    return null
  }
  if (now - s.lastSeen.getTime() > 60_000) {
    await db.collection('sessions').updateOne({ _id: id as never }, { $set: { lastSeen: new Date() } })
  }
  const user = await db.collection('staff').findOne({ _id: s.userId as never })
  if (!user || user.active === false) return null
  return { ...out<StaffUser>(user), hasPin: !!user.pinHash, sessionId: id }
}

export async function revokeSessions(userId: string, exceptSessionId?: string) {
  const db = await getDb()
  await db.collection('sessions').deleteMany({ userId, ...(exceptSessionId ? { _id: { $ne: exceptSessionId as never } } : {}) })
}

/* ── One-time codes (2FA, password reset, guest portal) ───────────────────── */

export interface ChallengeDoc {
  _id: string
  purpose: 'login' | 'reset' | 'portal'
  subject: string
  codeHash: string
  attempts: number
  expiresAt: Date
  meta?: Record<string, unknown>
}

export async function createChallenge(purpose: ChallengeDoc['purpose'], subject: string, code: string, minutes = 10, meta?: Record<string, unknown>) {
  const db = await getDb()
  await db.collection<ChallengeDoc>('challenges').deleteMany({ purpose, subject })
  const id = newId('ch_')
  await db.collection<ChallengeDoc>('challenges').insertOne({ _id: id, purpose, subject, codeHash: sha(code), attempts: 0, expiresAt: new Date(Date.now() + minutes * 60_000), meta })
  return id
}

/** Returns the challenge when the code matches. Five wrong attempts burn it. */
export async function consumeChallenge(id: string, code: string, purpose: ChallengeDoc['purpose']) {
  const db = await getDb()
  const col = db.collection<ChallengeDoc>('challenges')
  const ch = await col.findOne({ _id: id, purpose })
  if (!ch || ch.expiresAt.getTime() < Date.now()) return { ok: false as const, error: 'This code has expired. Request a new one.' }
  if (ch.attempts >= 5) {
    await col.deleteOne({ _id: id })
    return { ok: false as const, error: 'Too many attempts. Request a new code.' }
  }
  if (!safeEqual(ch.codeHash, sha(code.trim()))) {
    await col.updateOne({ _id: id }, { $inc: { attempts: 1 } })
    return { ok: false as const, error: 'That code is not correct.' }
  }
  await col.deleteOne({ _id: id })
  return { ok: true as const, challenge: ch }
}

/* ── Manager approval PINs ────────────────────────────────────────────────── */

/** Finds the active manager whose personal PIN matches. */
export async function managerByPin(pin: string) {
  if (!/^\d{4,6}$/.test(pin)) return null
  const db = await getDb()
  const managers = await db.collection('staff').find({ role: 'manager', active: { $ne: false }, pinHash: { $exists: true } }).toArray()
  for (const m of managers) if (await bcrypt.compare(pin, m.pinHash as string)) return out<StaffUser>(m)
  return null
}

/* ── Guest portal tokens ──────────────────────────────────────────────────── */

const key = () => new TextEncoder().encode(env.authSecret)

export async function signPortal(resId: string) {
  const token = await new SignJWT({ resId }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('2h').sign(key())
  const jar = await cookies()
  jar.set(PORTAL_COOKIE, token, { httpOnly: true, secure: env.isProd, sameSite: 'lax', path: '/', maxAge: 7200 })
}

export async function portalResId() {
  const jar = await cookies()
  const token = jar.get(PORTAL_COOKIE)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, key())
    return typeof payload.resId === 'string' ? payload.resId : null
  } catch {
    return null
  }
}

/** Signed, expiring token for links in emails (payment links, surveys). */
export async function signLink(payload: Record<string, string>, expires = '14d') {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(expires).sign(key())
}

export async function verifyLink(token: string) {
  try {
    const { payload } = await jwtVerify(token, key())
    return payload as Record<string, string>
  } catch {
    return null
  }
}

export const maskEmail = (email: string) => email.replace(/^(.)(.*)(.@.*)$/, (_, a, b, c) => `${a}${'•'.repeat(Math.min(6, b.length))}${c}`)
