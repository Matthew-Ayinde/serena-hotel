'use client'

import { RotateCcw } from 'lucide-react'
import Link from 'next/link'
import { useEffect } from 'react'
import { Button, EmptyState, Panel } from '@/components/ui'

/**
 * Catches a crash in one staff screen. The shell (sidebar, top bar) stays up, so staff can
 * retry or move to another screen instead of losing the whole app to a blank page.
 */
export default function StaffError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const digest = error instanceof Error && 'digest' in error ? String((error as Error & { digest?: string }).digest ?? '') : ''
  return (
    <Panel>
      <EmptyState
        icon={<RotateCcw className="size-5" />}
        title="This screen hit a problem"
        body={`Nothing you saved is lost. Try again, or open another screen from the menu.${digest ? ` Reference ${digest}.` : ''}`}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={() => retry()}>Try again</Button>
            <Link href="/staff/dashboard" className="inline-flex h-9 items-center rounded-[10px] px-3 text-[13px] font-medium ring-1 ring-line ring-inset hover:bg-sunken">Dashboard</Link>
          </div>
        }
      />
    </Panel>
  )
}
