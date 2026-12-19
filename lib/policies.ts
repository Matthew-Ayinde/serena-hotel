import { arrivalAt } from './holds'
import type { HotelProfile, Reservation } from './types'

/** "13:00" → "1:00 PM". */
export function clock(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Group bookings of this many rooms or more fall under the group cancellation rule. */
export const GROUP_MIN_ROOMS = 5
export const GROUP_PENALTY_PERCENT = 50
export const BREAKFAST_HOURS = '7:00 AM – 10:00 AM'

/** The hotel's published policies, shown on /policies and summarised elsewhere. */
export function hotelPolicies(hotel: Pick<HotelProfile, 'checkInTime' | 'checkOutTime'>) {
  const ci = clock(hotel.checkInTime)
  const co = clock(hotel.checkOutTime)
  return [
    {
      id: 'reservations',
      title: 'Reservations and bookings',
      items: [
        'A reservation is guaranteed only once payment has been made.',
        'All reservations are subject to room availability.',
        'A booking is confirmed upon successful payment.',
      ],
    },
    {
      id: 'payment',
      title: 'Payment',
      items: [
        'Online reservations are paid on this website through Paystack, our secure payment gateway.',
        'You can pay in full when you book, or reserve now and pay in full before your reservation’s payment deadline. Unpaid reservations are released automatically.',
        'Walk-in guests are welcome. Walk-in payments are accepted at the hotel by cash or POS.',
      ],
    },
    {
      id: 'cancellation',
      title: 'Cancellation and refunds',
      items: [
        'Payments made for reservations are non-refundable.',
        `A reservation cancelled after the check-in time of ${ci} on the day of arrival is treated as a no-show. It is non-refundable and cannot be moved to another date.`,
        `A reservation cancelled within 24 hours before the check-in time of ${ci} will be moved to another date convenient for the guest, subject to availability.`,
        `A reservation made after the check-in time of ${ci} on the day of arrival cannot be moved to another date or refunded if cancelled.`,
        `For group bookings of ${GROUP_MIN_ROOMS} rooms or more, cancellation after the check-in time of ${ci} attracts a ${GROUP_PENALTY_PERCENT}% penalty on the total amount paid.`,
      ],
    },
    {
      id: 'checkin',
      title: 'Check-in and check-out',
      items: [
        `Check-in time: ${ci}.`,
        `Check-out time: ${co}.`,
        'All guests must present valid identification at check-in: a National Identification Card, Driver’s Licence, International Passport or other valid government-issued ID.',
        'Every room accommodates a maximum of two (2) guests.',
      ],
    },
    {
      id: 'visitors',
      title: 'Guests and visitors',
      items: [
        'All visitors must report to reception on arrival.',
        'Reception will contact the guest being visited for confirmation.',
        'Once the guest confirms and approves, visitors may wait in the hotel lobby or proceed to the guest’s room, subject to hotel regulations.',
        'All visitors must comply with the hotel’s security procedures and regulations.',
      ],
    },
  ]
}

/** One line for booking screens and emails. */
export const cancellationSummary = (checkInTime: string) =>
  `Payments are non-refundable. Before ${clock(checkInTime)} on your arrival day you can move your stay to another date, subject to availability. After that it is treated as a no-show.`

export type StayTerms = {
  /** unpaid: a reservation hold with nothing paid. open: paid, before check-in time on arrival day. closed: check-in time has passed. */
  stage: 'unpaid' | 'open' | 'closed'
  /** The guest may move the stay to other dates (subject to availability). */
  canMove: boolean
  /** Why the stay cannot be moved, when it cannot. */
  reason?: string
}

/**
 * What the cancellation policy allows for a booking right now. Pure, so the guest portal, the
 * staff drawer and the server commands all agree.
 */
export function stayTerms(res: Pick<Reservation, 'checkIn' | 'createdAt' | 'hold'>, checkInTime: string, now = Date.now()): StayTerms {
  const arrival = arrivalAt(res.checkIn, checkInTime).getTime()
  if (res.hold) return { stage: 'unpaid', canMove: now < arrival }
  if (now >= arrival) return { stage: 'closed', canMove: false, reason: `The check-in time of ${clock(checkInTime)} on your arrival day has passed, so this booking can no longer be changed or refunded. It is treated as a no-show if you do not arrive.` }
  const created = new Date(res.createdAt).getTime()
  if (created >= arrival) return { stage: 'open', canMove: false, reason: `This booking was made after the check-in time on its arrival day, so it cannot be moved to another date or refunded.` }
  return { stage: 'open', canMove: true }
}
