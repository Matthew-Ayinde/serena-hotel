import { currentStaff } from '@/lib/server/auth'
import { getDb } from '@/lib/server/db'
import { bad, handle } from '@/lib/server/http'

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const db = await getDb()
  const file = await db.collection('files').findOne({ _id: id as never })
  if (!file) return bad('Not found', 404)
  // Room, gallery and guest-review photos are shown on the public website; everything else is staff-only.
  const isPublic = file.folder === 'rooms' || file.folder === 'gallery' || file.folder === 'testimonials'
  if (!isPublic && !(await currentStaff())) return bad('Sign in to view this file.', 401)
  return new Response(Buffer.from(file.data as string, 'base64'), {
    headers: { 'Content-Type': file.mime as string, 'Cache-Control': isPublic ? 'public, max-age=86400' : 'private, max-age=3600' },
  })
})
