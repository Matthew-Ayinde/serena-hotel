'use client'

import { Ban, Crown } from 'lucide-react'
import { ROOM_STATE_META, type RoomState } from '@/lib/rooms'
import type { ResStatus, Source } from '@/lib/types'
import { Badge, cn } from '../ui'

export function RoomStateBadge({ state, short }: { state: RoomState; short?: boolean }) {
  const m = ROOM_STATE_META[state]
  return (
    <Badge tone={m.tone} dot>
      {short ? m.short : m.label}
    </Badge>
  )
}

const RES: Record<ResStatus, { label: string; tone: 'neutral' | 'gold' | 'danger' | 'warn' }> = {
  confirmed: { label: 'Confirmed', tone: 'neutral' },
  checked_in: { label: 'In house', tone: 'gold' },
  checked_out: { label: 'Checked out', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  no_show: { label: 'No-show', tone: 'warn' },
}

export const ResStatusBadge = ({ status }: { status: ResStatus }) => <Badge tone={RES[status].tone}>{RES[status].label}</Badge>

const SOURCE_COLOR: Record<Source, string> = {
  Website: 'text-gold-ink',
  Phone: 'text-ink-2',
  'Walk-in': 'text-ink-2',
  'Booking.com': 'text-info',
  Expedia: 'text-warn',
  Airbnb: 'text-danger',
  Corporate: 'text-ok',
  Agent: 'text-ink-2',
}

export const SourceLabel = ({ source }: { source: Source }) => <span className={cn('text-xs font-medium', SOURCE_COLOR[source])}>{source}</span>

export const VipMark = () => (
  <span title="VIP guest" className="inline-flex h-[18px] items-center gap-1 rounded bg-gold px-1.5 text-[10px] font-bold tracking-wide text-on-gold">
    <Crown className="size-2.5" />
    VIP
  </span>
)

export const BlacklistMark = ({ reason }: { reason?: string }) => (
  <span title={reason} className="inline-flex h-[18px] items-center gap-1 rounded bg-danger-soft px-1.5 text-[10px] font-bold tracking-wide text-danger">
    <Ban className="size-2.5" />
    BLACKLISTED
  </span>
)
