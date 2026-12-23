'use client'

import { cardDetails } from '@/lib/card-tasks'
import { toast } from '@/lib/client/toast'
import type { Reservation } from '@/lib/types'
import { ActionButton, Button } from '@/components/ui'

export function CardDetails({ stay, room }: { stay: Reservation; room: string }) {
  const fields = cardDetails(stay, room)
  if (!fields) return null

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(label + ' copied', 'Verify the details in CardLock before issuing.')
    } catch {
      window.prompt('Select and copy manually', text)
    }
  }

  return (
    <div className="no-print my-3 rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>CardLock details</strong>
        <Button size="sm" type="button" onClick={() => copy(fields.map(([k, v]) => k + ': ' + v).join(' / '), 'Summary')}>
          Copy summary
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {fields.map(([label, value]) => (
          <ActionButton key={label} type="button" aria-label={'Copy ' + label + ' ' + value}
            onClick={() => copy(value, label)} className="rounded-md border border-line p-2 text-left hover:bg-sunken">
            <span className="block text-xs text-ink-2">{label}</span>
            <span className="num text-sm font-semibold">{value}</span>
          </ActionButton>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-2">Select a field to copy its value. Copying does not issue a card.</p>
    </div>
  )
}
