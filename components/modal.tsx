'use client'

import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from './ui'

const SIZE = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  side = false,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof SIZE
  side?: boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className={cn('fixed inset-0 z-50 flex', side ? 'justify-end' : 'items-end justify-center overflow-y-auto sm:items-start sm:p-6 sm:pt-[8vh]')}>
      <div className="fixed inset-0 bg-[#0e0d0a]/45 backdrop-blur-[2px]" onClick={() => close.current()} aria-hidden />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative z-10 flex w-full flex-col border-line bg-surface shadow-pop outline-none',
          side ? 'animate-slide-in h-full max-w-lg border-l' : cn('animate-toast max-h-[92dvh] rounded-t-2xl border sm:my-auto sm:max-h-none sm:rounded-2xl', SIZE[size]),
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em]">{title}</h2>
            {description && <div className="mt-0.5 text-[13px] text-ink-3">{description}</div>}
          </div>
          <button type="button" onClick={() => close.current()} aria-label="Close" className="-mr-1.5 rounded-md p-1.5 text-ink-3 hover:bg-sunken hover:text-ink">
            <X className="size-4" />
          </button>
        </div>
        <div className={cn('px-5 py-4', side ? 'scroll-thin flex-1 overflow-y-auto' : 'scroll-thin overflow-y-auto sm:overflow-visible')}>{children}</div>
        {footer && <div className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-line bg-sunken px-5 py-3', !side && 'sm:rounded-b-2xl')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
