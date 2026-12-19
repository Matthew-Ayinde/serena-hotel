import Image, { type ImageProps, type StaticImageData } from 'next/image'
import classic from '@/public/images/rooms/classic.jpg'
import deluxe from '@/public/images/rooms/deluxe.jpg'
import superDeluxe from '@/public/images/rooms/super-deluxe.jpg'
import executiveDeluxe from '@/public/images/rooms/executive-deluxe.jpg'
import executiveSuite from '@/public/images/rooms/executive-suite.jpg'
import exterior from '@/public/images/serena/exterior.jpg'
import boardroom from '@/public/images/serena/boardroom.jpg'
import bar from '@/public/images/bar.jpg'
import spa from '@/public/images/spa.jpg'

// Keep saved photo paths stable while giving the optimizer a new URL whenever a file changes.
const photos: Record<string, StaticImageData> = {
  '/images/rooms/classic.jpg': classic,
  '/images/rooms/deluxe.jpg': deluxe,
  '/images/rooms/super-deluxe.jpg': superDeluxe,
  '/images/rooms/executive-deluxe.jpg': executiveDeluxe,
  '/images/rooms/executive-suite.jpg': executiveSuite,
  '/images/serena/exterior.jpg': exterior,
  '/images/serena/boardroom.jpg': boardroom,
  '/images/bar.jpg': bar,
  '/images/spa.jpg': spa,
}

export default function HotelImage({ src, alt, ...props }: ImageProps) {
  const photo = typeof src === 'string' ? photos[src] : undefined
  return <Image {...props} src={photo ?? src} alt={alt} />
}
