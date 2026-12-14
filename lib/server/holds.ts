import 'server-only'
import { REMINDER_HOURS } from '../holds'
import { runCommand, WEB_ACTOR } from './commands'
import { getDb } from './db'

/**
 * Expires unpaid "reserve now, pay later" holds and sends the one reminder before the deadline.
 *
 * There is no minute-level cron on this deployment, so this runs lazily: just before anything
 * that depends on availability or on a hold's state (public quotes, checkout, the guest portal,
 * pay links, staff sync), throttled per instance, plus once a day from the cron.
 */
const THROTTLE_MS = 60_000
let lastRun = 0
let running: Promise<SweepResult> | null = null
let indexed = false

export type SweepResult = { released: number; reminded: number; checked: number }

export function sweepHolds(opts: { force?: boolean } = {}): Promise<SweepResult> {
  if (running) return running
  if (!opts.force && Date.now() - lastRun < THROTTLE_MS) return Promise.resolve({ released: 0, reminded: 0, checked: 0 })
  lastRun = Date.now()
  running = run()
    .catch((e) => {
      console.error('[holds] sweep failed', (e as Error).message)
      lastRun = 0
      return { released: 0, reminded: 0, checked: 0 }
    })
    .finally(() => {
      running = null
    })
  return running
}

async function run(): Promise<SweepResult> {
  const db = await getDb()
  const col = db.collection('reservations')
  if (!indexed) {
    indexed = true
    col.createIndex({ status: 1, 'hold.until': 1 }, { sparse: true }).catch(() => (indexed = false))
  }
  const now = new Date()
  const remindBefore = new Date(now.getTime() + REMINDER_HOURS * 3_600_000).toISOString()
  const [expired, soon] = await Promise.all([
    col.find({ status: 'confirmed', 'hold.until': { $lte: now.toISOString() } }, { projection: { _id: 1 } }).limit(100).toArray(),
    col.find({ status: 'confirmed', 'hold.until': { $gt: now.toISOString(), $lte: remindBefore }, 'hold.reminded': { $ne: true }, 'hold.checkout': { $ne: true } }, { projection: { _id: 1 } }).limit(100).toArray(),
  ])
  let released = 0
  let reminded = 0
  for (const r of expired) {
    const o = await runCommand(WEB_ACTOR, 'hold.release', { resId: String(r._id) }, { system: true, internal: true })
    if (o.ok && o.released) released++
    else if (!o.ok) console.error('[holds] release', r._id, o.error)
  }
  for (const r of soon) {
    const o = await runCommand(WEB_ACTOR, 'hold.remind', { resId: String(r._id) }, { system: true, internal: true })
    if (o.ok && o.sent) reminded++
  }
  return { released, reminded, checked: expired.length + soon.length }
}
