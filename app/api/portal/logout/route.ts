import { cookies } from 'next/headers'
import { PORTAL_COOKIE } from '@/lib/server/auth'
import { handle, json } from '@/lib/server/http'

export const POST = handle(async () => {
  ;(await cookies()).delete(PORTAL_COOKIE)
  return json({ ok: true })
})
