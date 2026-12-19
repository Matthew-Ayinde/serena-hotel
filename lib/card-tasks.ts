import type { Reservation } from './types'

type Stay = Pick<Reservation, 'status' | 'cardReturn' | 'requestedCards' | 'cardsForCurrentStayDetails' | 'cardRevision'>

export function cardTask(stay: Stay) {
  if (stay.status === 'checked_out' && stay.cardReturn === 'follow-up') return 'Check card return'
  if (stay.status !== 'checked_in') return null
  const recorded = stay.cardsForCurrentStayDetails ?? 0
  if (stay.cardRevision && !recorded) return 'Review changed stay in CardLock'
  const remaining = (stay.requestedCards ?? 0) - recorded
  return remaining > 0 ? remaining + (remaining === 1 ? ' card pending' : ' cards pending') : null
}

export function cardDetails(stay: Stay & Pick<Reservation, 'checkIn' | 'checkOut' | 'roomId'>, room: string) {
  if (stay.status !== 'checked_in' || !stay.roomId || !room || room === '-') return null
  const pending = Math.max(0, (stay.requestedCards ?? 0) - (stay.cardsForCurrentStayDetails ?? 0))
  return [
    ['Room', room],
    ['Arrival', stay.checkIn],
    ['Departure', stay.checkOut],
    ['Cards pending', String(pending)],
  ] as const
}
