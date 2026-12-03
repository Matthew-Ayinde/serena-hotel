import 'server-only'
import { v2 as cloudinary } from 'cloudinary'
import { env } from './env'
import { getDb, newId } from './db'

let configured = false

/** Stores an image (data URL) and returns a URL. Cloudinary when configured, else MongoDB (small files only). */
export async function storeImage(dataUrl: string, folder: string): Promise<string> {
  const match = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/i.exec(dataUrl)
  if (!match) throw new Error('Unsupported file. Upload a PNG, JPG or WebP image.')
  const bytes = Math.ceil((match[3]!.length * 3) / 4)
  if (bytes > 6 * 1024 * 1024) throw new Error('Image is larger than 6 MB.')
  if (env.cloudinary.configured) {
    if (!configured) {
      cloudinary.config({ cloud_name: env.cloudinary.name, api_key: env.cloudinary.key, api_secret: env.cloudinary.secret, secure: true })
      configured = true
    }
    const res = await cloudinary.uploader.upload(dataUrl, {
      folder: `serena/${folder}`,
      type: folder === 'ids' ? 'authenticated' : 'upload',
      resource_type: 'image',
      transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }],
    })
    return res.secure_url
  }
  if (bytes > 900 * 1024) throw new Error('Image too large for storage without Cloudinary (max 900 KB). Configure Cloudinary or use a smaller photo.')
  const db = await getDb()
  const id = newId('f_')
  await db.collection('files').insertOne({ _id: id as never, mime: match[1], data: match[3], folder, at: new Date() })
  return `/api/files/${id}`
}
