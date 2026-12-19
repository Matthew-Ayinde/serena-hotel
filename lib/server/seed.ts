import 'server-only'
import type { Db, Document } from 'mongodb'
import { dateRange, isWeekend, nightsBetween, shift, todayISO } from '../dates'
import {
  DEFAULT_HOTEL,
  HALLS_DEFAULT,
  INSPECTION_CHECKLIST,
  MENU_DEFAULT,
  HOTEL_ROOMS,
  ROOM_TYPES_DEFAULT,
  SERVICES_DEFAULT,
  STOCK_DEFAULT,
  defaultSettings,
} from '../defaults'
import { initialsOf } from '../format'
import { phoneKey } from '../guests'
import { withTaxes } from '../pricing'
import { planPrice } from '../rates'
import type {
  AuditEntry,
  Charge,
  Company,
  DailyStat,
  Dept,
  Guest,
  HkStatus,
  HotelEvent,
  PayMethod,
  Payment,
  Reservation,
  Room,
  Source,
  StaffUser,
  Task,
} from '../types'
import { hashPassword } from './auth'
import { env } from './env'

export const COUNTER_START = { reservation: 24811, check: 1043, invoice: 8851, po: 301, receipt: 50001 }

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = ['Adebayo', 'Chiamaka', 'Oluwaseun', 'Emeka', 'Fatima', 'Ngozi', 'Kunle', 'Halima', 'Folake', 'Tobi', 'Aisha', 'Yusuf', 'Amaka', 'Bayo', 'Chidi', 'Segun', 'Zainab', 'Victor', 'Lola', 'Ifeoma', 'Bisi', 'Kelechi', 'Adebola', 'Nnamdi', 'Bukola', 'Ifeanyi', 'Temitope', 'Grace', 'Usman', 'Chioma', 'Damilola', 'Uche', 'Hauwa', 'Tunde', 'Funke', 'Obinna', 'Sade', 'Musa', 'Ebere', 'Kayode']
const LAST = ['Okafor', 'Nwosu', 'Adeyemi', 'Okonkwo', 'Bello', 'Eze', 'Ogunleye', 'Sule', 'Adebayo', 'Akinola', 'Abubakar', 'Danjuma', 'Obi', 'Adekunle', 'Anyanwu', 'Afolabi', 'Lawal', 'Martins', 'Chukwu', 'Nnaji', 'Ogunbiyi', 'Okeke', 'Alade', 'Umeh', 'Ajayi', 'Okoro', 'Garba', 'Balogun', 'Oyelaran', 'Ibekwe', 'Usman', 'Onyeka', 'Fashola', 'Bankole', 'Nwachukwu']
const INTL: [string, string, string, string][] = [
  ['Daniel', 'Mensah', 'Ghanaian', '+233 24 418 2290'],
  ['Sarah', 'Whitfield', 'British', '+44 7700 900412'],
  ['Michael', 'Brennan', 'American', '+1 617 555 0193'],
  ['Pierre', 'Lambert', 'French', '+33 6 12 44 80 19'],
  ['Elena', 'Petrova', 'German', '+49 151 2233 8841'],
  ['Hannah', 'Koenig', 'Swiss', '+41 79 334 12 09'],
  ['Thomas', 'Reid', 'British', '+44 7911 123456'],
  ['Samuel', 'Owusu', 'Ghanaian', '+233 24 667 1092'],
  ['Olivia', 'Hartmann', 'German', '+49 160 552 7718'],
  ['Marco', 'Bianchi', 'Italian', '+39 347 112 9083'],
  ['Kofi', 'Boateng', 'Ghanaian', '+233 50 118 2245'],
  ['Ahmed', 'Saleh', 'Emirati', '+971 50 334 8812'],
  ['Wei', 'Chen', 'Chinese', '+86 138 0013 4421'],
  ['Amara', 'Diallo', 'Senegalese', '+221 77 412 0098'],
  ['James', 'Carter', 'American', '+1 202 555 0147'],
]
const PREFS = ['High floor', 'Quiet room away from lift', 'Extra pillows', 'Non-smoking', 'Feather-free pillows', 'Late check-out if possible', 'Still water on arrival', 'Halal meals', 'Vegetarian', 'Airport transfer', 'Lagoon view', 'Twin beds']
const COMPANIES: Omit<Company, 'id'>[] = [
  { name: 'Kestrel Energy Ltd', contact: 'Mrs Ronke Ade', email: 'travel@kestrelenergy.ng', phone: '+234 1 270 4410', address: 'Plot 12, Admiralty Way, Lekki', creditLimit: 5_000_000, discount: 15, kind: 'Corporate' },
  { name: 'Atlas Grid Nigeria', contact: 'David Ojo', email: 'admin@atlasgrid.ng', phone: '+234 1 631 2200', creditLimit: 3_000_000, discount: 12, kind: 'Corporate' },
  { name: 'Meridian Bank Plc', contact: 'Ada Nwankwo', email: 'protocol@meridianbank.ng', phone: '+234 1 448 9000', creditLimit: 8_000_000, discount: 18, kind: 'Corporate' },
  { name: 'Horizon Travels', contact: 'Femi Lawal', email: 'bookings@horizontravels.ng', phone: '+234 809 221 4433', creditLimit: 1_500_000, discount: 10, kind: 'Agent', commission: 8 },
]

export async function seedDatabase(db: Db) {
  const today = todayISO()
  const rand = mulberry32(20261202)
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!
  const now = Date.now()
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString()
  const sample = env.seedSample
  const settings = defaultSettings(today)
  const docs: Record<string, Document[]> = {}
  const add = <T extends { id: string }>(coll: string, obj: T) => {
    const { id, ...rest } = obj as { id: string } & Record<string, unknown>
    ;(docs[coll] ??= []).push({ _id: id, ...rest, _u: new Date() })
  }

  /* Staff */
  const gmPass = await hashPassword(env.admin.password)
  const staffPass = await hashPassword(env.seedStaffPassword)
  const staff: (StaffUser & { passwordHash: string })[] = [
    { id: 'u-gm', name: env.admin.name, email: env.admin.email, title: 'General Manager', role: 'manager', initials: initialsOf(env.admin.name), active: true, passwordHash: gmPass, mustChangePassword: true, department: 'Management', startDate: '2024-01-08', salary: 1_200_000 },
  ]
  if (sample) {
    const people: [string, string, StaffUser['role'], string, string, number][] = [
      ['u-dm', 'Bola Johnson', 'manager', 'Duty Manager', 'Management', 650_000],
      ['u-fd', 'Tunde Bakare', 'frontdesk', 'Front Office Agent', 'Front office', 280_000],
      ['u-fd2', 'Ruth Akande', 'frontdesk', 'Front Office Agent', 'Front office', 280_000],
      ['u-hk', 'Grace Eze', 'housekeeping', 'Room Attendant', 'Housekeeping', 180_000],
      ['hk-2', 'Blessing Udo', 'housekeeping', 'Room Attendant', 'Housekeeping', 180_000],
      ['hk-3', 'Chinedu Obi', 'housekeeping', 'Room Attendant', 'Housekeeping', 180_000],
      ['hk-sup', 'Joy Akpan', 'housekeeping', 'Housekeeping Supervisor', 'Housekeeping', 260_000],
      ['u-pos', 'Musa Ibrahim', 'restaurant', 'Restaurant Cashier', 'Food & beverage', 200_000],
      ['u-st', 'Kemi Balogun', 'storekeeper', 'Storekeeper', 'Stores', 220_000],
      ['u-acc', 'Ifeanyi Okoro', 'accountant', 'Accountant', 'Finance', 420_000],
      ['u-mt', 'Sunday Ade', 'maintenance', 'Maintenance Technician', 'Engineering', 230_000],
    ]
    for (const [id, name, role, title, department, salary] of people) {
      const email = `${name.split(' ')[0]!.toLowerCase()}.${name.split(' ')[1]!.toLowerCase()}@serenahotelandsuites.ng`
      staff.push({ id, name, email, title, role, initials: initialsOf(name), active: true, passwordHash: staffPass, mustChangePassword: true, department, startDate: shift(today, -Math.floor(rand() * 900) - 60), salary, phone: `+234 80${Math.floor(rand() * 10)} ${Math.floor(100 + rand() * 899)} ${Math.floor(1000 + rand() * 8999)}` })
    }
  }
  for (const s of staff) add('staff', s)

  /* Rooms and types */
  for (const t of ROOM_TYPES_DEFAULT) add('roomTypes', t)
  // Demo assignments only. A clean installation requires staff to activate each room.
  const OOO: Record<string, string> = sample ? { '403': 'Demo maintenance', '404': 'Demo maintenance' } : {}
  const rooms: Room[] = HOTEL_ROOMS.map(({ floor, number }, index) => {
    const demoType = index < 11 ? 'CLS' : index < 21 ? 'DLX' : index < 28 ? 'SDX' : index < 30 ? 'EDX' : 'EXS'
    return { id: 'r' + number, number, floor, typeId: sample ? demoType : '', active: sample,
      hk: OOO[number] ? 'ooo' : 'clean', oooReason: OOO[number] }
  })
  const typeOf = (id: string) => ROOM_TYPES_DEFAULT.find((t) => t.id === id)!

  /* Rates */
  const seasons = [
    { id: 'se1', name: 'Trade fair week', start: shift(today, 5), end: shift(today, 9), adjust: 0.15 },
    { id: 'se2', name: 'Festive peak', start: `${today.slice(0, 4)}-12-18`, end: `${Number(today.slice(0, 4)) + 1}-01-03`, adjust: 0.35 },
  ]
  for (const s of seasons) add('seasons', s)
  const rules: [string, object][] = [
    [`EXS|${shift(today, 1)}`, { price: 185000 }],
    [`CLS|${shift(today, 6)}`, { stopSell: true }],
    [`CLS|${shift(today, 7)}`, { stopSell: true }],
    [`EDX|${shift(today, 5)}`, { minStay: 2 }],
    [`EXS|${shift(today, 5)}`, { minStay: 2 }],
  ]
  for (const [id, r] of rules) add('dayRules', { id, typeId: id.split('|')[0], date: id.split('|')[1], ...r })
  for (const p of [
    { code: 'DIRECT10', percent: 10, validUntil: shift(today, 60), uses: 14, active: true, note: 'Website exclusive' },
    { code: 'KESTREL15', percent: 15, validUntil: shift(today, 200), uses: 9, active: true, note: 'Kestrel Energy staff' },
    { code: 'RAINY20', percent: 20, validUntil: shift(today, -12), uses: 31, active: false, note: 'Rainy-season campaign (ended)' },
  ])
    add('promos', { id: p.code, ...p })

  /* Catalogues */
  for (const m of MENU_DEFAULT) add('menu', { ...m, active: true })
  for (const s of SERVICES_DEFAULT) add('services', { ...s, active: true })
  for (const h of HALLS_DEFAULT) add('halls', h)
  const onHand: Record<string, number> = { st1: 14, st2: 52, st3: 38, st4: 4, st5: 18, st6: 2, st7: 3, st8: 46, st9: 12, st10: 5, st11: 64, st12: 420, st13: 262, st14: 30, st15: 9, st16: 26, st17: 34 }
  for (const s of STOCK_DEFAULT) add('stock', { ...s, onHand: sample ? onHand[s.id] ?? s.par : 0 })
  const companies = COMPANIES.map((c, i) => ({ id: `co${i + 1}`, ...c }))
  for (const c of companies) add('companies', c)
  for (const ch of [
    { id: 'Booking.com', connected: false, commission: 0.17, mapping: { CLS: 'Classic Queen Room', DLX: 'Deluxe King Room', SDX: 'Superior King Room with Lagoon View', EDX: 'Executive King Room', EXS: 'Executive Suite with Lagoon View' } },
    { id: 'Expedia', connected: false, commission: 0.18, mapping: { CLS: 'Classic Room, 1 Queen Bed', DLX: 'Deluxe Room, 1 King Bed', SDX: 'Superior Room, Lagoon View', EDX: 'Executive Room, Lounge Access', EXS: 'Executive Suite' } },
    { id: 'Airbnb', connected: false, commission: 0.15, mapping: { CLS: 'Calm queen room in VI', DLX: 'Deluxe king room', SDX: 'Lagoon-side king room', EDX: 'Executive room with lounge', EXS: 'Executive suite on the lagoon' } },
  ])
    add('channels', ch)

  const counters = { reservation: 0, check: 0, invoice: 0, po: 0, receipt: 0 }

  if (sample) {
    /* Guests */
    const guests: Guest[] = []
    const usedNames = new Set<string>()
    const mkGuest = (g: Partial<Guest> & Pick<Guest, 'firstName' | 'lastName' | 'phone' | 'nationality'>): Guest => {
      const id = `g${guests.length + 1}`
      const guest: Guest = {
        id,
        email: `${g.firstName.toLowerCase()}.${g.lastName.toLowerCase()}@${pick(['gmail.com', 'yahoo.com', 'outlook.com'])}`,
        stays: Math.floor(rand() * rand() * 7),
        preferences: rand() < 0.35 ? [pick(PREFS)] : [],
        marketing: rand() < 0.65,
        loyaltyPoints: 0,
        createdAt: hoursAgo(24 * (30 + Math.floor(rand() * 600))),
        ...g,
      }
      guest.loyaltyPoints = guest.stays * Math.floor(80 + rand() * 120)
      guests.push(guest)
      usedNames.add(`${guest.firstName} ${guest.lastName}`)
      return guest
    }
    // Story guests first.
    const vip = mkGuest({ firstName: 'Folake', lastName: 'Adebayo', phone: '+234 803 990 1146', email: 'folake@adebayoarchitects.com', nationality: 'Nigerian', vip: true, stays: 8, preferences: ['Lagoon view', 'Fresh fruit in room', 'Feather-free pillows'], idType: 'International passport', idNumber: 'A11938205' })
    const dupA = mkGuest({ firstName: 'Chiamaka', lastName: 'Nwosu', phone: '+234 809 774 1203', email: 'chiamaka@nwosulegal.com', nationality: 'Nigerian', vip: true, stays: 6, preferences: ['High floor', 'Still water on arrival'], idType: "Driver's licence", idNumber: 'LAG-AKW-77213' })
    const dupB = mkGuest({ firstName: 'Chiamaka', lastName: 'Nwosu', phone: '0809 774 1203', email: 'chiamaka.nwosu@gmail.com', nationality: 'Nigerian', stays: 2, preferences: ['Extra towels'] })
    mkGuest({ firstName: 'Peter', lastName: 'Adamu', phone: '+234 807 115 6623', email: 'p.adamu@yahoo.com', nationality: 'Nigerian', stays: 1, blacklist: { reason: 'Left without settling a ₦145,000 bill (Room 206, March 2026)', at: '2026-03-14T09:30:00.000Z', by: 'u-gm' } })
    const corp = mkGuest({ firstName: 'Oluwaseun', lastName: 'Adeyemi', phone: '+234 806 553 0981', email: 'seun.adeyemi@kestrelenergy.ng', nationality: 'Nigerian', company: 'Kestrel Energy Ltd', stays: 9, preferences: ['Invoice to company'] })
    for (const [f, l, nat, ph] of INTL) mkGuest({ firstName: f, lastName: l, nationality: nat, phone: ph })
    while (guests.length < 150) {
      const f = pick(FIRST)
      const l = pick(LAST)
      if (usedNames.has(`${f} ${l}`)) continue
      const company = rand() < 0.12 ? pick(companies.filter((c) => c.kind === 'Corporate')).name : undefined
      mkGuest({ firstName: f, lastName: l, nationality: 'Nigerian', phone: `+234 ${pick(['803', '805', '806', '807', '809', '810', '813', '816', '818'])} ${Math.floor(100 + rand() * 899)} ${Math.floor(1000 + rand() * 8999)}`, company, vip: rand() < 0.05 })
    }
    guests.forEach((g) => add('guests', { ...g, phoneKey: phoneKey(g.phone) }))

    /* Reservations: a timeline per room from 20 days ago to 45 days ahead. */
    const reservations: Reservation[] = []
    const charges: Charge[] = []
    const payments: Payment[] = []
    const regular = guests.filter((g) => !g.blacklist && g.id !== dupB.id)
    let gi = 0
    const nextGuest = () => regular[(gi = (gi + 7) % regular.length)]!
    const SOURCES_W: [Source, number][] = [['Website', 0.24], ['Booking.com', 0.24], ['Phone', 0.14], ['Walk-in', 0.08], ['Corporate', 0.14], ['Expedia', 0.08], ['Airbnb', 0.04], ['Agent', 0.04]]
    const pickSource = () => {
      let r = rand()
      for (const [s, w] of SOURCES_W) if ((r -= w) <= 0) return s
      return 'Website' as Source
    }
    const resRoom = new Map<string, string>()
    let chargeSeq = 1
    const cid = () => `c${chargeSeq++}`

    for (const room of rooms) {
      let day = -20 - Math.floor(rand() * 4)
      const ooo = !!OOO[room.number]
      while (day < 45) {
        const gap = rand() < 0.62 ? 0 : 1 + Math.floor(rand() * (day > 10 ? 6 : 3))
        day += gap
        const len = Math.max(1, Math.round(1.5 + rand() * rand() * 7))
        const inD = day
        const outD = day + len
        day = outD
        if (ooo && outD > -2 && inD < 5) continue
        if (outD < -16 || inD > 44) continue
        // Booking pace: the further ahead, the fewer rooms are already sold.
        if (inD > 2 && rand() < Math.min(0.8, inD / 40)) continue
        const checkIn = shift(today, inD)
        const checkOut = shift(today, outD)
        const status: Reservation['status'] = outD < 0 ? 'checked_out' : inD < 0 ? 'checked_in' : inD === 0 ? (rand() < 0.12 ? 'checked_in' : 'confirmed') : 'confirmed'
        const finalStatus = outD === 0 && status === 'checked_in' && rand() < 0.22 ? 'checked_out' : status
        const source = pickSource()
        const guest = source === 'Corporate' ? pick(guests.filter((g) => g.company)) : nextGuest()
        const planId = source === 'Corporate' ? 'CORP' : len >= 7 ? 'LONG' : rand() < 0.35 ? 'BB' : 'RO'
        const rate = planPrice(settings.ratePlans, planId, typeOf(room.typeId).rate)
        const id = `res${reservations.length + 1}`
        const unassigned = finalStatus === 'confirmed' && (source === 'Booking.com' || source === 'Expedia') && rand() < 0.12 && inD <= 6
        const res: Reservation = {
          id,
          code: `${DEFAULT_HOTEL.codePrefix}-${COUNTER_START.reservation + reservations.length}`,
          guestId: guest.id,
          typeId: room.typeId,
          roomId: unassigned ? null : room.id,
          checkIn,
          checkOut,
          adults: Math.min(typeOf(room.typeId).capacity, 1 + (rand() < 0.55 ? 1 : 0)),
          children: rand() < 0.08 ? 1 : 0,
          status: finalStatus,
          source,
          ratePlan: planId,
          rate,
          eta: finalStatus === 'confirmed' ? pick(['13:00', '14:00', '15:30', '16:30', '18:00', '19:00', '21:00']) : undefined,
          notes: source === 'Corporate' ? `Bill to ${guest.company ?? 'company'} (city ledger)` : source === 'Booking.com' ? 'Pay at hotel (Booking.com)' : undefined,
          createdAt: `${shift(today, Math.min(inD, 0) - 3 - Math.floor(rand() * 20))}T10:${String(Math.floor(rand() * 59)).padStart(2, '0')}:00.000Z`,
          createdBy: source === 'Website' ? 'web' : 'u-fd',
          checkedInAt: finalStatus === 'checked_in' || finalStatus === 'checked_out' ? `${checkIn}T14:${String(10 + Math.floor(rand() * 49)).padStart(2, '0')}:00.000Z` : undefined,
          checkedOutAt: finalStatus === 'checked_out' ? `${checkOut}T10:${String(10 + Math.floor(rand() * 49)).padStart(2, '0')}:00.000Z` : undefined,
          postedNights: [],
          keyCards: finalStatus === 'checked_in' ? Math.max(1, Math.min(2, guest ? 2 : 1)) : undefined,
        }
        if (unassigned) res.notes = 'OTA booking — assign room'
        resRoom.set(id, room.number)
        // Posted room nights and extras.
        let extrasNet = 0
        if (finalStatus === 'checked_in' || finalStatus === 'checked_out') {
          for (const night of dateRange(checkIn, len)) {
            if (night >= today) break
            res.postedNights.push(night)
            charges.push({ id: cid(), resId: id, date: night, time: `${night}T22:55:00.000Z`, dept: 'Room', desc: `Room ${room.number} · ${settings.ratePlans.find((p) => p.id === planId)!.name}`, amount: rate, by: 'system' })
          }
          const extraCount = Math.floor(rand() * 3.2)
          for (let k = 0; k < extraCount; k++) {
            const nightOffset = Math.floor(rand() * Math.max(1, Math.min(len, -inD)))
            const date = shift(checkIn, nightOffset)
            if (date >= today) continue
            const [dept, desc, amount]: [Dept, string, number] = pick([
              ['Restaurant', `Restaurant · Check #${900 + chargeSeq}`, 12000 + Math.round(rand() * 30) * 1000],
              ['Bar', `Pool bar · Check #${900 + chargeSeq}`, 6000 + Math.round(rand() * 18) * 1000],
              ['Room service', `Room service · Check #${900 + chargeSeq}`, 9000 + Math.round(rand() * 20) * 1000],
              ['Laundry', `Laundry · ${2 + Math.floor(rand() * 8)} items`, 5000 + Math.round(rand() * 10) * 1000],
              ['Minibar', `Minibar · ${1 + Math.floor(rand() * 4)} items`, 2500 + Math.round(rand() * 6) * 1000],
            ] as [Dept, string, number][])
            charges.push({ id: cid(), resId: id, date, time: `${date}T19:${String(10 + Math.floor(rand() * 49)).padStart(2, '0')}:00.000Z`, dept, desc, amount, by: dept === 'Laundry' ? 'u-fd' : 'u-pos' })
            extrasNet += amount
          }
        }
        // Payments.
        const fullStay = withTaxes(rate * len + extrasNet).total
        const postedNet = res.postedNights.length * rate + extrasNet
        const payAt = (date: string, method: PayMethod, amount: number, ref?: string, by = 'u-fd') =>
          payments.push({ id: `p${payments.length + 1}`, resId: id, time: `${date}T11:20:00.000Z`, date, method, amount, ref, by })
        if (finalStatus === 'checked_out') {
          const method: PayMethod = source === 'Corporate' ? 'City ledger' : source === 'Website' ? 'Paystack' : pick(['Card', 'Cash', 'Bank transfer'] as PayMethod[])
          payAt(checkOut, method, withTaxes(postedNet).total, method === 'Paystack' ? `PSK-T${88000000 + Math.floor(rand() * 999999)}` : method === 'Card' ? `POS-AUTH ${400000 + Math.floor(rand() * 99999)}` : undefined, method === 'Paystack' ? 'web' : 'u-fd')
          if (method === 'City ledger') payments.at(-1)!.company = guest.company
          res.invoiceNo = `INV-${String(COUNTER_START.invoice + counters.invoice++).padStart(6, '0')}`
        } else if (source === 'Website') {
          payAt(shift(today, Math.min(inD, 0) - 2), 'Paystack', rand() < 0.5 ? fullStay : withTaxes(rate).total, `PSK-T${88000000 + Math.floor(rand() * 999999)}`, 'web')
        } else if (source === 'Walk-in' && finalStatus === 'checked_in') {
          payAt(checkIn, 'Cash', fullStay)
        } else if (source === 'Phone' && rand() < 0.6) {
          payAt(shift(today, Math.min(inD, 0) - 1), pick(['Bank transfer', 'Card'] as PayMethod[]), Math.round(withTaxes(rate).total / 1000) * 1000, `TRF/${pick(['ZEN', 'GTB', 'ACC'])}/${10000 + Math.floor(rand() * 89999)}`)
        } else if ((source === 'Expedia' || source === 'Airbnb') && finalStatus !== 'confirmed') {
          payAt(checkIn, 'Card', fullStay, `VCC ${source}`)
        }
        reservations.push(res)
      }
    }

    // Story beats on top of the generated timeline.
    const arrivalsToday = reservations.filter((r) => r.checkIn === today && r.status === 'confirmed' && r.roomId)
    const exsArrival = arrivalsToday.find((r) => r.typeId === 'EXS') ?? arrivalsToday[0]
    if (exsArrival) {
      exsArrival.guestId = vip.id
      exsArrival.source = 'Website'
      exsArrival.eta = '14:00'
      exsArrival.adults = 2
      exsArrival.notes = 'VIP — anniversary. Fruit plate and card in room.'
    }
    const inHouseExs = reservations.find((r) => r.status === 'checked_in' && r.checkOut > today && r.typeId !== 'CLS' && r.id !== exsArrival?.id)
    if (inHouseExs) {
      inHouseExs.guestId = dupA.id
      inHouseExs.notes = 'VIP — GM welcome amenity delivered'
    }
    const future = reservations.find((r) => r.status === 'confirmed' && r.checkIn > shift(today, 8) && r.roomId)
    if (future) {
      future.guestId = dupB.id
      future.source = 'Phone'
      future.notes = 'Booked by phone — check for existing profile'
    }
    const corpRes = reservations.find((r) => r.status === 'checked_in' && r.source === 'Corporate')
    if (corpRes) corpRes.guestId = corp.id
    const cancelled = reservations.filter((r) => r.status === 'confirmed' && r.checkIn > shift(today, 3)).slice(0, 3)
    for (const c of cancelled) {
      c.status = 'cancelled'
      c.cancelReason = 'Guest changed travel plans'
    }
    const noShow = reservations.find((r) => r.status === 'checked_out' && r.checkIn === shift(today, -2) && r.source === 'Booking.com')
    if (noShow) {
      noShow.status = 'no_show'
      noShow.invoiceNo = undefined
      noShow.checkedInAt = undefined
      noShow.checkedOutAt = undefined
      noShow.postedNights = []
      for (let i = charges.length - 1; i >= 0; i--) if (charges[i]!.resId === noShow.id) charges.splice(i, 1)
      for (let i = payments.length - 1; i >= 0; i--) if (payments[i]!.resId === noShow.id) payments.splice(i, 1)
    }
    counters.reservation = reservations.length

    // Room housekeeping status from the timeline.
    const inHouse = new Map(reservations.filter((r) => r.status === 'checked_in' && r.roomId).map((r) => [r.roomId!, r]))
    const departedToday = new Set(reservations.filter((r) => r.status === 'checked_out' && r.checkOut === today && r.roomId).map((r) => r.roomId!))
    const arrivingToday = new Set(reservations.filter((r) => r.status === 'confirmed' && r.checkIn === today && r.roomId).map((r) => r.roomId!))
    for (const room of rooms) {
      if (room.hk === 'ooo') continue
      let hk: HkStatus = 'clean'
      if (departedToday.has(room.id)) hk = 'dirty'
      else if (inHouse.has(room.id)) hk = rand() < 0.45 ? 'dirty' : 'clean'
      else if (arrivingToday.has(room.id)) hk = rand() < 0.4 ? 'inspected' : rand() < 0.5 ? 'dirty' : 'clean'
      else hk = rand() < 0.15 ? 'inspected' : rand() < 0.08 ? 'dirty' : 'clean'
      room.hk = hk
    }
    if (exsArrival?.roomId) rooms.find((r) => r.id === exsArrival.roomId)!.hk = 'inspected'
    for (const r of rooms) add('rooms', r)

    // Lifetime spend from completed stays, so the guest list can sort by value.
    const spendBy = new Map<string, number>()
    for (const r of reservations) {
      if (r.status !== 'checked_out') continue
      const net = charges.filter((c) => c.resId === r.id).reduce((s, c) => s + c.amount, 0)
      spendBy.set(r.guestId, (spendBy.get(r.guestId) ?? 0) + withTaxes(net).total)
    }
    for (const d of docs.guests ?? []) d.spend = spendBy.get(d._id as string) ?? 0
    for (const r of reservations) add('reservations', r)
    for (const c of charges) add('charges', c)
    for (const p of payments) add('payments', p)

    /* Housekeeping tasks for today */
    const attendants = ['u-hk', 'hk-2', 'hk-3']
    let ti = 1
    const tasks: Task[] = []
    for (const room of rooms) {
      if (room.hk === 'dirty') {
        const occupied = inHouse.has(room.id)
        tasks.push({ id: `t${ti++}`, roomId: room.id, type: occupied ? 'Stay-over' : 'Departure clean', assignee: attendants[room.floor % 3]!, status: 'todo', date: today, createdAt: hoursAgo(3), note: arrivingToday.has(room.id) ? 'Arrival today. Clean first.' : undefined })
      }
    }
    const firstGrace = tasks.find((t) => t.assignee === 'u-hk')
    if (firstGrace) {
      firstGrace.status = 'in_progress'
      firstGrace.startedAt = hoursAgo(0.4)
    }
    const toInspect = rooms.filter((r) => r.hk === 'clean' && arrivingToday.has(r.id)).slice(0, 4)
    for (const r of toInspect) tasks.push({ id: `t${ti++}`, roomId: r.id, type: 'Inspection', assignee: 'hk-sup', status: 'todo', date: today, createdAt: hoursAgo(2), note: 'Arrival today, needs sign-off.', checklist: INSPECTION_CHECKLIST.map((item) => ({ item, done: false })) })
    for (const t of tasks) add('tasks', t)

    /* Maintenance */
    let mi = 1
    for (const [num, reason] of Object.entries(OOO)) add('maintenance', { id: `mt${mi++}`, roomId: `r${num}`, issue: reason, blocksRoom: true, status: 'in_progress', priority: 'urgent', assignee: 'u-mt', createdAt: hoursAgo(20 + mi * 3), createdBy: 'u-hk' })
    add('maintenance', { id: `mt${mi++}`, area: 'Pool deck', issue: 'Two loungers with broken straps', blocksRoom: false, status: 'open', priority: 'low', createdAt: hoursAgo(30), createdBy: 'u-dm' })
    add('preventive', { id: 'pm1', title: 'Generator service', area: 'Plant room', everyDays: 30, lastDone: shift(today, -27), assignee: 'u-mt' })
    add('preventive', { id: 'pm2', title: 'AC filter cleaning, floors 1–3', area: 'Guest floors', everyDays: 60, lastDone: shift(today, -64), assignee: 'u-mt' })
    add('preventive', { id: 'pm3', title: 'Pool water test', area: 'Pool', everyDays: 7, lastDone: shift(today, -3), assignee: 'u-mt' })
    add('preventive', { id: 'pm4', title: 'Fire extinguisher inspection', area: 'Whole building', everyDays: 90, lastDone: shift(today, -40) })

    /* Requests, lost & found */
    const ih = [...inHouse.values()]
    const gName = (id: string) => {
      const g = guests.find((x) => x.id === id)!
      return `${g.firstName} ${g.lastName}`
    }
    if (ih[0]) add('requests', { id: 'rq1', resId: ih[0].id, roomId: ih[0].roomId, guestName: gName(ih[0].guestId), kind: 'Request', dept: 'Housekeeping', text: 'Extra pillows and a baby cot', status: 'open', priority: 'normal', createdAt: hoursAgo(1.2), createdBy: 'u-fd' })
    if (ih[1]) add('requests', { id: 'rq2', resId: ih[1].id, roomId: ih[1].roomId, guestName: gName(ih[1].guestId), kind: 'Complaint', dept: 'Maintenance', text: 'Shower pressure is low', status: 'in_progress', priority: 'high', createdAt: hoursAgo(2.5), createdBy: 'u-fd' })
    if (ih[2]) add('requests', { id: 'rq3', resId: ih[2].id, roomId: ih[2].roomId, guestName: gName(ih[2].guestId), kind: 'Request', dept: 'Concierge', text: 'Dinner reservation at a seafood restaurant in Lekki for 8 pm', status: 'resolved', priority: 'normal', createdAt: hoursAgo(5), createdBy: 'u-fd', resolvedAt: hoursAgo(4), resolution: 'Booked at Shiro, confirmation sent to the guest.' })
    add('lostFound', { id: 'lf1', item: 'Black leather wallet', foundAt: hoursAgo(26), location: 'Restaurant', foundBy: 'u-pos', status: 'held' })
    add('lostFound', { id: 'lf2', item: 'iPhone charger', foundAt: hoursAgo(50), location: 'Room 302', roomId: 'r302', foundBy: 'hk-2', status: 'held' })
    add('handovers', { id: 'ho1', at: hoursAgo(7), by: 'u-fd2', shift: 'Night', note: 'Quiet night. Two late arrivals checked in. Room 403 still out of order, technician due 10:00. Kestrel group invoice to be sent today.', cashCounted: 185000 })

    /* Inventory history */
    const mv = (d: number, stockId: string, kind: string, qty: number, store: string, note: string, by: string, toStore?: string) => {
      const item = STOCK_DEFAULT.find((s) => s.id === stockId)!
      add('movements', { id: `mv${(docs.movements?.length ?? 0) + 1}`, at: `${shift(today, d)}T09:${String(10 + (docs.movements?.length ?? 0)).padStart(2, '0')}:00.000Z`, date: shift(today, d), stockId, item: item.name, kind, qty, store, toStore, note, by })
    }
    mv(0, 'st1', 'Issue', -24, 'Bar store', 'To pool bar', 'u-pos')
    mv(0, 'st11', 'Issue', -18, 'Housekeeping store', 'Daily room set-up', 'hk-sup')
    mv(-1, 'st8', 'Received', 40, 'Kitchen store', 'GRN against PO-000300', 'u-st')
    mv(-1, 'st9', 'Wastage', -2, 'Kitchen store', 'Spoiled, cold room door left open', 'u-st')
    mv(-2, 'st5', 'Transfer', -4, 'Bar store', 'Minibar restock', 'u-st', 'Housekeeping store')
    mv(-2, 'st2', 'Received', 48, 'Bar store', 'GRN against PO-000299', 'u-st')
    add('purchaseOrders', { id: 'po1', number: 'PO-000301', supplier: 'Mile 12 market', lines: [{ stockId: 'st6', name: 'Basmati rice', qty: 6, cost: 82000 }, { stockId: 'st7', name: 'Vegetable oil', qty: 2, cost: 74000 }], status: 'sent', createdAt: hoursAgo(20), createdBy: 'u-st' })
    counters.po = 1

    /* Expenses for the last 30 days */
    let ei = 1
    for (const d of dateRange(shift(today, -30), 30)) {
      if (rand() < 0.5) add('expenses', { id: `ex${ei++}`, date: d, category: 'Utilities (power, diesel, water)', description: 'Diesel for generators', amount: 180000 + Math.round(rand() * 80) * 1000, method: 'Bank transfer', supplier: 'Ardova Plc', by: 'u-acc' })
      if (rand() < 0.4) add('expenses', { id: `ex${ei++}`, date: d, category: 'Food & beverage purchases', description: 'Fresh produce, Mile 12', amount: 90000 + Math.round(rand() * 60) * 1000, method: 'Cash', supplier: 'Mile 12 market', by: 'u-acc' })
      if (rand() < 0.08) add('expenses', { id: `ex${ei++}`, date: d, category: 'Repairs & maintenance', description: 'AC servicing', amount: 120000, method: 'Bank transfer', supplier: 'CoolAir Services', by: 'u-acc' })
    }

    /* Events */
    const events: Omit<HotelEvent, 'id' | 'createdAt'>[] = [
      { name: 'Kestrel Energy quarterly training', client: 'Kestrel Energy Ltd', hallId: 'h2', start: shift(today, 2), days: 2, pax: 45, status: 'Confirmed', value: 3_850_000, paid: 3_850_000, times: '08:30 – 17:00', menu: 'Breakfast buffet, two tea breaks, working lunch', setup: 'Classroom, 6 tables of 8, trainer table', av: 'Projector, 2 handheld mics, flip charts' },
      { name: 'Okafor–Bello wedding reception', client: 'Mrs Ngozi Okafor', hallId: 'h1', start: shift(today, 6), days: 1, pax: 260, status: 'Contract signed', value: 12_400_000, paid: 6_200_000, times: '16:00 – 23:30', menu: 'Cocktail canapés, three-course plated dinner, cake service', setup: '26 round tables of 10, high table, dance floor', av: 'Stage lighting, PA system, DJ booth power' },
      { name: 'Fintech founders breakfast', client: 'Lekki Founders Circle', hallId: 'h3', start: shift(today, 1), days: 1, pax: 14, status: 'Tentative', value: 480_000, paid: 0, times: '07:30 – 10:00', menu: 'Continental breakfast, fresh juice', setup: 'Boardroom table', av: 'Screen with HDMI, video-call camera' },
      { name: 'Legal practitioners’ annual dinner', client: 'Victoria Island Law Society', hallId: 'h1', start: shift(today, 13), days: 1, pax: 180, status: 'Quote sent', value: 7_250_000, paid: 0, times: '18:30 – 23:00', menu: 'Welcome drinks, buffet dinner, dessert station', setup: '18 round tables of 10, lectern', av: 'Lectern mic, 2 screens, live band power' },
      { name: 'Product launch rehearsal', client: 'Brightline Telecoms', hallId: 'h2', start: shift(today, 9), days: 1, pax: 30, status: 'Enquiry', value: 1_200_000, paid: 0, times: '10:00 – 15:00', menu: 'Lunch buffet', setup: 'Theatre, 30 chairs, stage riser', av: 'LED screen, wireless mics' },
    ]
    events.forEach((e, i) => add('events', { id: `ev${i + 1}`, ...e, createdAt: hoursAgo(100 + i * 20) }))

    /* HR */
    for (const s of staff) {
      for (const d of dateRange(today, 7)) {
        const w = (Number(d.slice(8)) + s.id.length) % 7
        add('roster', { id: `ro-${s.id}-${d}`, staffId: s.id, date: d, shift: w === 0 ? 'Off' : (['Morning', 'Afternoon', 'Night'] as const)[w % 3] })
      }
    }
    add('leave', { id: 'lv1', staffId: 'hk-2', kind: 'Annual', start: shift(today, 10), end: shift(today, 14), reason: 'Family wedding in Enugu', status: 'pending', createdAt: hoursAgo(30) })
    add('leave', { id: 'lv2', staffId: 'u-fd2', kind: 'Sick', start: shift(today, -6), end: shift(today, -5), status: 'approved', createdAt: hoursAgo(160), decidedBy: 'u-gm' })
    add('incidents', { id: 'in1', staffId: 'u-fd', date: shift(today, -3), kind: 'Commendation', note: 'Guest letter praising quick help with a lost passport.', by: 'u-gm' })

    /* Service bookings */
    if (ih[3]) add('serviceBookings', { id: 'sb1', serviceId: 'sv1', name: 'Signature massage (60 min)', resId: ih[3].id, guestName: gName(ih[3].guestId), date: today, time: '17:00', price: 35000, status: 'booked', createdAt: hoursAgo(3), by: 'u-fd' })

    /* Surveys */
    const departed = reservations.filter((r) => r.status === 'checked_out').slice(0, 6)
    departed.forEach((r, i) => add('surveys', { id: `sv${i + 1}`, resId: r.id, guestName: gName(r.guestId), at: `${r.checkOut}T18:00:00.000Z`, overall: [5, 4, 5, 3, 5, 4][i], cleanliness: [5, 4, 5, 4, 5, 5][i], service: [5, 5, 4, 3, 5, 4][i], food: [4, 4, 5, 3, 4, 4][i], comment: ['Lovely stay, the front desk team were wonderful.', 'Room was spotless. Breakfast could open earlier.', 'Great lagoon view.', 'Wi-Fi dropped twice in the evening.', 'Will be back for our anniversary!', ''][i] }))

    /* Audit trail starting point */
    const audit: Omit<AuditEntry, 'id'>[] = [
      { at: hoursAgo(9.5), userId: 'system', module: 'System', action: 'Night audit closed', detail: `Business date ${shift(today, -1)} closed`, ref: shift(today, -1) },
      { at: hoursAgo(5.1), userId: 'u-hk', module: 'Maintenance', action: 'Room out of order', detail: `Room 403: ${OOO['403']} · room blocked from sale` },
      { at: hoursAgo(3.1), userId: 'u-dm', module: 'Housekeeping', action: 'Tasks assigned', detail: `${tasks.length} housekeeping tasks assigned for today` },
      { at: hoursAgo(0.4), userId: 'u-hk', module: 'Housekeeping', action: 'Cleaning started', detail: firstGrace ? `Room ${firstGrace.roomId.slice(1)} · ${firstGrace.type}` : 'Cleaning started' },
    ]
    audit.forEach((a, i) => add('audit', { id: `a${i + 1}`, ...a }))
  } else {
    for (const r of rooms) add('rooms', r)
  }

  /* 60 days of locked daily figures (history before go-live) */
  const totalRooms = rooms.filter(r => r.active && r.hk !== 'ooo').length
  for (const date of dateRange(shift(today, -60), 60)) {
    const weekend = isWeekend(date)
    const occ = Math.min(0.95, 0.56 + (weekend ? 0.2 : 0) + rand() * 0.16)
    const roomsSold = sample ? Math.round(occ * totalRooms) : 0
    const adr = Math.round((76000 + rand() * 12000 + (weekend ? 6000 : 0)) / 100) * 100
    const roomRevenue = roomsSold * adr
    const fnbRevenue = Math.round((roomRevenue * (0.22 + rand() * 0.08) + (weekend ? 600000 * rand() : 0)) / 500) * 500
    const otherRevenue = Math.round((roomRevenue * (0.03 + rand() * 0.03)) / 500) * 500
    const w: Record<Source, number> = { Website: 0.22 + rand() * 0.06, 'Booking.com': 0.25 + rand() * 0.06, Expedia: 0.07 + rand() * 0.03, Airbnb: 0.03 + rand() * 0.02, Phone: 0.14 + rand() * 0.04, 'Walk-in': 0.07 + rand() * 0.03, Corporate: 0.12 + rand() * 0.04, Agent: 0.03 + rand() * 0.02 }
    const tw = Object.values(w).reduce((a, b) => a + b, 0)
    const bySource = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round((roomRevenue * v) / tw)]))
    const stat: DailyStat = { id: date, date, roomsAvailable: totalRooms, roomsSold, roomRevenue, fnbRevenue, otherRevenue, bySource, byPlan: { RO: Math.round(roomRevenue * 0.45), BB: Math.round(roomRevenue * 0.33), CORP: Math.round(roomRevenue * 0.15), LONG: Math.round(roomRevenue * 0.07) }, arrivals: Math.round(roomsSold / 3.2), departures: Math.round(roomsSold / 3.3), noShows: rand() < 0.3 ? 1 : 0 }
    add('dailyStats', stat)
  }

  settings.lastAuditDate = shift(today, -1)
  add('settings', { id: 'main', ...settings } as never)
  add('counters', { id: 'reservation', seq: counters.reservation } as never)
  add('counters', { id: 'invoice', seq: counters.invoice } as never)
  add('counters', { id: 'check', seq: counters.check } as never)
  add('counters', { id: 'po', seq: counters.po } as never)
  add('counters', { id: 'receipt', seq: counters.receipt } as never)

  for (const [coll, list] of Object.entries(docs)) {
    if (coll === 'counters' || coll === 'settings') continue
    await db.collection(coll).insertMany(list, { ordered: false })
  }
  // Settings last: its presence marks the database as seeded.
  for (const c of docs.counters ?? []) await db.collection('counters').updateOne({ _id: c._id }, { $set: { seq: c.seq } }, { upsert: true })
  await db.collection('settings').insertOne(docs.settings![0]!)
  void nightsBetween
}

/** Seeds an empty database once. Safe to call on every request (cheap check, lock against races). */
let seeding: Promise<void> | null = null
export async function ensureSeeded(db: Db) {
  const exists = await db.collection('settings').findOne({ _id: 'main' as never }, { projection: { _id: 1 } })
  if (exists) return
  seeding ??= (async () => {
    const lock = await db
      .collection('counters')
      .findOneAndUpdate({ _id: 'seed-lock' as never }, { $setOnInsert: { at: new Date() } }, { upsert: true, returnDocument: 'before' })
    if (lock) {
      // Another instance is seeding; wait for it.
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 1000))
        if (await db.collection('settings').findOne({ _id: 'main' as never }, { projection: { _id: 1 } })) return
      }
      return
    }
    console.info('[seed] Empty database — seeding Serena Hotel and Suites…')
    await seedDatabase(db)
    console.info('[seed] Done.')
  })().finally(() => {
    seeding = null
  })
  await seeding
}
