import Image from 'next/image'
import { cn } from '@/lib/cn'

/** The hotel's logo, shown exactly as supplied (a 150 × 150 gold tile). Only a soft
    corner radius, ring and shadow are added around it so it sits with the site's UI. */
export function Logo({ size = 44, priority, className, alt = 'Serena Hotel & Suites logo' }: { size?: number; priority?: boolean; className?: string; alt?: string }) {
  return (
    <span className={cn('relative block shrink-0 overflow-hidden rounded-[10px]', className)} style={{ width: size, height: size }}>
      <Image src="/images/brand/logo.png" alt={alt} width={150} height={150} sizes={`${size}px`} priority={priority} quality={95} className="size-full" />
    </span>
  )
}
