'use client'

import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react'
import Image from '@/components/site/hotel-image'
import { useCallback, useEffect, useState } from 'react'
import type { GalleryImage } from '@/lib/types'
import { cn } from '@/lib/cn'

/* Mosaic, repeating every five photos: a large square, a tall portrait, two small
   frames stacked beside it, then a wide panoramic strip. On phones it folds into two
   columns using the same spans. */
const TILE = [
  'col-span-2 row-span-2',
  'row-span-2',
  '',
  '',
  'col-span-2 lg:col-span-4',
]

const SIZES = [
  '(min-width: 1024px) 50vw, 100vw',
  '(min-width: 1024px) 25vw, 50vw',
  '(min-width: 1024px) 25vw, 50vw',
  '(min-width: 1024px) 25vw, 50vw',
  '(min-width: 1024px) 100vw, 100vw',
]

/** next/image can only optimise our own paths and Cloudinary; anything else is shown as-is. */
const optimisable = (url: string) => url.startsWith('/') || url.startsWith('https://res.cloudinary.com/')

export function Gallery({ images }: { images: GalleryImage[] }) {
  const [open, setOpen] = useState<number | null>(null)

  return (
    <>
      <div className="mt-14 grid grid-flow-dense auto-rows-[150px] grid-cols-2 gap-3 sm:auto-rows-[200px] sm:gap-4 lg:auto-rows-[230px] lg:grid-cols-4">
        {images.map((img, i) => (
          <button
            key={img.id}
            type="button"
            onClick={() => setOpen(i)}
            className={cn('group relative overflow-hidden rounded-2xl bg-sunken text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold', TILE[i % 5])}
            aria-label={`Open photo: ${img.caption || img.alt}`}
          >
            <Image
              src={img.url}
              alt={img.alt}
              fill
              sizes={SIZES[i % 5]}
              unoptimized={!optimisable(img.url)}
              className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.06]"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-noir/75 via-noir/0 to-noir/0 opacity-60 transition-opacity duration-500 group-hover:opacity-100" />
            <span className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-cream/90 text-noir opacity-0 transition-all duration-500 group-hover:opacity-100 group-focus-visible:opacity-100">
              <Expand className="size-4" />
            </span>
            {img.caption && (
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-cream sm:p-5">
                <span className="translate-y-1 font-display text-[18px] leading-tight transition-transform duration-500 group-hover:translate-y-0 sm:text-[22px]">{img.caption}</span>
                <span className="num hidden text-[11px] tracking-[0.2em] text-cream/70 sm:block">{String(i + 1).padStart(2, '0')}</span>
              </span>
            )}
          </button>
        ))}
      </div>
      {open !== null && <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  )
}

function Lightbox({ images, index, onIndex, onClose }: { images: GalleryImage[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const go = useCallback((d: number) => onIndex((index + d + images.length) % images.length), [index, images.length, onIndex])
  const img = images[index]!

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
    }
  }, [go, onClose])

  return (
    <div role="dialog" aria-modal="true" aria-label="Photo gallery" className="fixed inset-0 z-[80] flex flex-col bg-noir/95 text-cream backdrop-blur-sm" onClick={onClose}>
      <div className="flex items-center justify-between px-5 py-4 sm:px-8">
        <span className="num text-[12px] tracking-[0.2em] text-cream/60">{String(index + 1).padStart(2, '0')} / {String(images.length).padStart(2, '0')}</span>
        <button type="button" onClick={onClose} className="flex size-10 items-center justify-center rounded-full border border-cream/20 hover:border-gold hover:text-gold" aria-label="Close gallery">
          <X className="size-5" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 px-4 sm:px-20" onClick={(e) => e.stopPropagation()}>
        <div className="relative size-full">
          <Image key={img.id} src={img.url} alt={img.alt} fill sizes="100vw" unoptimized={!optimisable(img.url)} className="animate-fade-up object-contain" />
        </div>
        {images.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} className="absolute top-1/2 left-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-noir/60 ring-1 ring-cream/20 hover:text-gold hover:ring-gold sm:left-5" aria-label="Previous photo">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" onClick={() => go(1)} className="absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-noir/60 ring-1 ring-cream/20 hover:text-gold hover:ring-gold sm:right-5" aria-label="Next photo">
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>
      <div className="px-5 py-5 text-center sm:px-8" onClick={(e) => e.stopPropagation()}>
        <p className="font-display text-[22px] leading-tight">{img.caption || img.alt}</p>
        {images.length > 1 && (
          <div className="scroll-thin mx-auto mt-4 flex max-w-3xl justify-center gap-2 overflow-x-auto pb-1">
            {images.map((t, i) => (
              <button key={t.id} type="button" onClick={() => onIndex(i)} className={cn('relative h-12 w-16 shrink-0 overflow-hidden rounded-md ring-2 transition-opacity', i === index ? 'ring-gold' : 'opacity-50 ring-transparent hover:opacity-100')} aria-label={`Show photo ${i + 1}`}>
                <Image src={t.url} alt="" fill sizes="64px" unoptimized={!optimisable(t.url)} className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
