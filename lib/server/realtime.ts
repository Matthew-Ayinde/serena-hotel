import 'server-only'
import Ably from 'ably'
import { env } from './env'

let rest: Ably.Rest | null | undefined
function getRest() {
  if (rest !== undefined) return rest
  rest = env.ablyKey ? new Ably.Rest({ key: env.ablyKey }) : null
  return rest
}

export const realtimeEnabled = () => !!env.ablyKey

/** Tells every connected staff device that some collections changed, so they pull a delta. */
export async function publishChange(colls: string[]) {
  const r = getRest()
  if (!r || !colls.length) return
  try {
    await r.channels.get('hotel').publish('changed', { colls, at: Date.now() })
  } catch (e) {
    console.error('[realtime] publish failed', e)
  }
}

export async function createTokenRequest(clientId: string) {
  const r = getRest()
  if (!r) return null
  return r.auth.createTokenRequest({ clientId, capability: { hotel: ['subscribe'] }, ttl: 60 * 60 * 1000 })
}
