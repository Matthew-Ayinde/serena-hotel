import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { siteGallery, DEFAULT_GALLERY, DEFAULT_TESTIMONIALS, DEFAULT_HOTEL, DEFAULT_RATE_PLANS, ROOM_TYPES_DEFAULT } from '../defaults'
import type { GalleryImage, Testimonial, HotelProfile, RatePlanDef, RoomType } from '../types'
import { getDb, outAll } from './db'

export interface SiteData {
  hotel: HotelProfile
  gallery: GalleryImage[]
  testimonials: Testimonial[]
  roomTypes: RoomType[]
  plans: RatePlanDef[]
  taxes: { serviceRate: number; vatRate: number; levyRate: number }
}

const FALLBACK: SiteData = { hotel: DEFAULT_HOTEL, gallery: DEFAULT_GALLERY, testimonials: DEFAULT_TESTIMONIALS, roomTypes: ROOM_TYPES_DEFAULT, plans: DEFAULT_RATE_PLANS.filter((p) => p.online), taxes: { serviceRate: 0.1, vatRate: 0.075, levyRate: 0 } }

/**
 * Hotel details and room types for the public website. Cached and served statically,
 * refreshed within minutes of a change (and immediately via revalidateTag('site')).
 */
export async function siteData(): Promise<SiteData> {
  'use cache'
  cacheTag('site')
  cacheLife({ stale: 300, revalidate: 600, expire: 86_400 })
  if (process.env.NEXT_PHASE === 'phase-production-build' || !process.env.MONGODB_URI) return FALLBACK
  try {
    const db = await getDb()
    const [settings, types] = await Promise.all([db.collection('settings').findOne({ _id: 'main' as never }), db.collection('roomTypes').find({}).sort({ sort: 1 }).toArray()])
    if (!settings) return FALLBACK
    return {
      hotel: { ...DEFAULT_HOTEL, ...(settings.hotel as HotelProfile) },
      gallery: siteGallery(settings.gallery as GalleryImage[] | undefined),
      testimonials: (settings.testimonials as Testimonial[] | undefined) ?? DEFAULT_TESTIMONIALS,
      roomTypes: types.length ? outAll<RoomType>(types) : ROOM_TYPES_DEFAULT,
      plans: ((settings.ratePlans as RatePlanDef[]) ?? DEFAULT_RATE_PLANS).filter((p) => p.online),
      taxes: { serviceRate: settings.serviceRate as number, vatRate: settings.vatRate as number, levyRate: (settings.levyRate as number) ?? 0 },
    }
  } catch (e) {
    console.error('[site] falling back to defaults', (e as Error).message)
    return FALLBACK
  }
}
