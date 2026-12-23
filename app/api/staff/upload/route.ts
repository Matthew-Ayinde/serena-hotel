import { canManageHousekeeping } from '@/lib/permissions'
import { bad, body, handle, json, requireStaff } from '@/lib/server/http'
import { storeImage } from '@/lib/server/uploads'

export const POST = handle(async (req: Request) => {
  const auth = await requireStaff()
  if (auth instanceof Response) return auth
  const { dataUrl, folder } = await body<{ dataUrl?: string; folder?: string }>(req)
  if (folder === 'inspections' && !canManageHousekeeping(auth.user.role)) return bad('Only housekeeping supervisors and managers can upload inspection photos.', 403)
  if (folder === 'ids') return bad('ID uploads are disabled.')
  if (!dataUrl) return bad('No file.')
  try {
    const url = await storeImage(dataUrl, ['inspections', 'maintenance', 'rooms', 'gallery', 'testimonials'].includes(folder ?? '') ? folder! : 'misc')
    return json({ ok: true, url })
  } catch (e) {
    return bad((e as Error).message)
  }
})
