import { connection } from 'next/server'
import { handle, json } from '@/lib/server/http'
import { paymentInfo } from '@/lib/server/payments'
import { publicInfo } from '@/lib/server/public'

export const GET = handle(async () => {
  await connection()
  return json({ ok: true, ...(await publicInfo()), checkout: paymentInfo() }, 200, { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' })
})
