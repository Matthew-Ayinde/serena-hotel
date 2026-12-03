'use client'

import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useToasts } from '@/lib/client/toast'
import { cn } from './ui'

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed right-4 bottom-4 left-4 z-[60] flex flex-col items-end gap-2 sm:left-auto sm:w-[380px]">
      {toasts.map((t) => {
        const Icon = t.tone === 'success' ? CircleCheck : t.tone === 'error' ? CircleAlert : Info
        return (
          <div key={t.id} className={cn('animate-toast pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-surface px-4 py-3 shadow-pop', t.tone === 'error' ? 'border-danger/30' : 'border-line')}>
            <Icon className={cn('mt-0.5 size-4 shrink-0', t.tone === 'success' && 'text-ok', t.tone === 'error' && 'text-danger', t.tone === 'info' && 'text-gold-ink')} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">{t.title}</div>
              {t.body && <div className="mt-0.5 text-xs text-ink-2">{t.body}</div>}
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="-mr-1 rounded p-0.5 text-ink-3 hover:text-ink">
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
