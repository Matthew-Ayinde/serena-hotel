/* Shared data model. Used by the server (MongoDB documents, with `id` mapped to `_id`)
   and by the client (the synced working set). Dates are YYYY-MM-DD strings in hotel
   (Africa/Lagos) time; timestamps are ISO strings. Money is whole naira, net of tax. */

export type Role =
  | 'manager'
  | 'frontdesk'
  | 'housekeeping'
  | 'restaurant'
  | 'storekeeper'
  | 'accountant'
  | 'maintenance'

export const ROLES: Role[] = ['manager', 'frontdesk', 'housekeeping', 'restaurant', 'storekeeper', 'accountant', 'maintenance']

/** What the client is allowed to know about a staff member. */
export interface StaffUser {
  id: string
  name: string
  email: string
  title: string
  role: Role
  initials: string
  active: boolean
  phone?: string
  department?: string
  hasPin?: boolean
  mustChangePassword?: boolean
  lastLoginAt?: string
  /* HR record */
  startDate?: string
  salary?: number
  bankAccount?: string
  emergencyContact?: string
}

export interface RoomType {
  id: string
  name: string
  /** Base nightly rate, room only, net of tax. */
  rate: number
  capacity: number
  /** Optional details, shown only when filled in (Rooms & rates). */
  bed?: string
  size?: number
  view?: string
  amenities: string[]
  description: string
  image: string
  gallery?: string[]
  sort: number
}

/** Housekeeping status. Occupancy is derived from reservations, never stored on the room. */
export type HkStatus = 'clean' | 'dirty' | 'inspected' | 'ooo'

export interface Room {
  id: string
  number: string
  typeId: string
  floor: number
  hk: HkStatus
  oooReason?: string
  notes?: string
  active: boolean
}

export interface Guest {
  id: string
  firstName: string
  lastName: string
  phone: string
  email: string
  nationality: string
  company?: string
  vip?: boolean
  /** Stays before this system went live (imported history). */
  stays: number
  preferences: string[]
  blacklist?: { reason: string; at: string; by: string }
  marketing?: boolean
  notes?: string
  anonymised?: boolean
  idType?: string
  idNumber?: string
  loyaltyPoints?: number
  /** Lifetime folio totals (incl. taxes) of completed stays in this system. */
  spend?: number
  createdAt?: string
}

export type ResStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled' | 'no_show'
export type Source = 'Website' | 'Phone' | 'Walk-in' | 'Booking.com' | 'Expedia' | 'Airbnb' | 'Corporate' | 'Agent'
export const SOURCES: Source[] = ['Website', 'Phone', 'Walk-in', 'Booking.com', 'Expedia', 'Airbnb', 'Corporate', 'Agent']

export interface RatePlanDef {
  id: string
  name: string
  /** 'fixed' adds `value` naira per night; 'percent' changes the rate by `value` percent. */
  kind: 'fixed' | 'percent'
  value: number
  description: string
  minNights?: number
  /** Offered on the public booking site. */
  online: boolean
}

export interface Reservation {
  id: string
  code: string
  guestId: string
  typeId: string
  roomId: string | null
  checkIn: string
  checkOut: string
  adults: number
  children: number
  status: ResStatus
  source: Source
  ratePlan: string
  /** Net average nightly rate, before service charge and VAT. */
  rate: number
  eta?: string
  notes?: string
  createdAt: string
  createdBy: string
  checkedInAt?: string
  checkedOutAt?: string
  signature?: string
  idFile?: string
  /** Business dates whose room charge has been posted by night audit. */
  postedNights: string[]
  invoiceNo?: string
  cancelReason?: string
  promoCode?: string
  groupId?: string
  agent?: string
  keyCards?: number
  requestedCards?: number
  cardRevision?: number
  cardsForCurrentStayDetails?: number
  cardReturn?: 'returned' | 'follow-up' | 'none' | 'loss-reported'
  preCheckIn?: { at: string; eta?: string; idType?: string; idNumber?: string; requests?: string }
  surveySent?: boolean
  /**
   * An unpaid booking that holds a room until `until`. `checkout` marks the short hold taken while
   * a guest is paying on Paystack ("Pay now"); otherwise it is a "Reserve" hold awaiting payment.
   * `deposit` is the amount required to secure it: the full stay total. Removed once that is paid;
   * on expiry the booking is cancelled and `expiredAt` set.
   */
  hold?: { until: string; deposit: number; reminded?: boolean; expiredAt?: string; checkout?: boolean; newGuest?: boolean }
}

export type Dept =
  | 'Room'
  | 'Restaurant'
  | 'Bar'
  | 'Room service'
  | 'Laundry'
  | 'Minibar'
  | 'Transport'
  | 'Spa'
  | 'Events'
  | 'Cancellation'
  | 'Discount'
  | 'Other'

export const DEPTS: Dept[] = ['Room', 'Restaurant', 'Bar', 'Room service', 'Laundry', 'Minibar', 'Transport', 'Spa', 'Events', 'Cancellation', 'Discount', 'Other']

export interface Charge {
  id: string
  resId: string
  date: string
  time: string
  dept: Dept
  desc: string
  /** Net amount; service charge and VAT are applied at folio level. Negative for discounts. */
  amount: number
  by: string
  ref?: string
  void?: { reason: string; by: string; approvedBy: string; at: string }
}

export type PayMethod = 'Cash' | 'Card' | 'Bank transfer' | 'Mobile money' | 'Paystack' | 'City ledger'
export const PAY_METHODS: PayMethod[] = ['Cash', 'Card', 'Bank transfer', 'Mobile money', 'Paystack', 'City ledger']

export interface Payment {
  id: string
  resId: string
  time: string
  date?: string
  method: PayMethod
  /** Positive for money received, negative for a refund. */
  amount: number
  ref?: string
  by: string
  shiftId?: string
  refund?: { reason: string; approvedBy: string }
  company?: string
}

export type TaskType = 'Departure clean' | 'Stay-over' | 'Inspection' | 'Deep clean'
export type TaskStatus = 'todo' | 'in_progress' | 'done'

export interface Task {
  id: string
  roomId: string
  type: TaskType
  assignee: string
  status: TaskStatus
  date: string
  createdAt: string
  startedAt?: string
  doneAt?: string
  note?: string
  checklist?: { item: string; done: boolean }[]
  photos?: string[]
}

export type Module =
  | 'Reservations'
  | 'Front desk'
  | 'Billing'
  | 'POS'
  | 'Housekeeping'
  | 'Maintenance'
  | 'Guests'
  | 'Rates'
  | 'Inventory'
  | 'Accounting'
  | 'Events'
  | 'HR'
  | 'Channels'
  | 'Services'
  | 'Settings'
  | 'Security'
  | 'System'

export const MODULES: Module[] = ['Reservations', 'Front desk', 'Billing', 'POS', 'Housekeeping', 'Maintenance', 'Guests', 'Rates', 'Inventory', 'Accounting', 'Events', 'HR', 'Channels', 'Services', 'Settings', 'Security', 'System']

export interface AuditEntry {
  id: string
  at: string
  userId: string
  module: Module
  action: string
  detail: string
  ref?: string
}

/** Figures locked by each night audit (also seeded for the history before go-live). */
export interface DailyStat {
  id: string
  date: string
  roomsAvailable: number
  roomsSold: number
  roomRevenue: number
  fnbRevenue: number
  otherRevenue: number
  bySource: Partial<Record<Source, number>>
  byPlan?: Record<string, number>
  arrivals?: number
  departures?: number
  noShows?: number
}

export type Outlet = 'Restaurant' | 'Bar' | 'Room service'

export interface MenuItem {
  id: string
  name: string
  category: string
  station: 'Kitchen' | 'Bar'
  price: number
  active: boolean
  /** Ingredients deducted from stock when the item is sold. */
  recipe?: { stockId: string; qty: number }[]
}

export interface TicketLine {
  itemId: string
  name: string
  qty: number
  price: number
  station: 'Kitchen' | 'Bar'
  sent?: number
}

export interface PosTicket {
  id: string
  number: number
  outlet: Outlet
  table?: string
  lines: TicketLine[]
  /** Net total after discount. */
  net: number
  discount?: number
  status: 'open' | 'settled' | 'posted' | 'void'
  settlement?: 'Room' | PayMethod | 'Split'
  payments?: { method: PayMethod; amount: number }[]
  resId?: string
  at: string
  closedAt?: string
  by: string
  reprints?: number
  happyHour?: boolean
  date: string
}

export interface Season {
  id: string
  name: string
  start: string
  end: string
  /** Fractional adjustment, e.g. 0.15 = +15%. */
  adjust: number
}

/** Per room type, per date restrictions and overrides. Key: `${typeId}|${date}`. */
export interface DayRule {
  price?: number
  stopSell?: boolean
  minStay?: number
}

export interface Promo {
  code: string
  percent: number
  validUntil: string
  uses: number
  active: boolean
  note?: string
}

export interface Company {
  id: string
  name: string
  contact: string
  email: string
  phone: string
  address?: string
  creditLimit: number
  /** Discount off the room rate in percent for the corporate rate plan. */
  discount: number
  kind: 'Corporate' | 'Agent'
  commission?: number
}

export interface Group {
  id: string
  name: string
  companyId?: string
  contact: string
  checkIn: string
  checkOut: string
  typeId: string
  rooms: number
  rate: number
  cutoff: string
  createdAt: string
  createdBy: string
}

export interface WaitlistEntry {
  id: string
  name: string
  phone: string
  email?: string
  typeId: string
  checkIn: string
  checkOut: string
  adults: number
  note?: string
  status: 'waiting' | 'offered' | 'booked' | 'closed'
  createdAt: string
}

export interface GuestRequest {
  id: string
  resId?: string
  roomId?: string
  guestName: string
  kind: 'Request' | 'Complaint'
  dept: 'Front desk' | 'Housekeeping' | 'Maintenance' | 'Restaurant' | 'Concierge'
  text: string
  status: 'open' | 'in_progress' | 'resolved'
  priority: 'normal' | 'high'
  createdAt: string
  createdBy: string
  resolvedAt?: string
  resolution?: string
}

export interface Handover {
  id: string
  at: string
  by: string
  shift: 'Morning' | 'Afternoon' | 'Night'
  note: string
  cashCounted?: number
}

export interface MaintenanceTicket {
  id: string
  roomId?: string
  area?: string
  issue: string
  blocksRoom: boolean
  status: 'open' | 'in_progress' | 'resolved'
  priority: 'low' | 'normal' | 'urgent'
  assignee?: string
  createdAt: string
  createdBy: string
  resolvedAt?: string
  resolution?: string
  photos?: string[]
}

export interface PreventiveJob {
  id: string
  title: string
  area: string
  everyDays: number
  lastDone: string
  assignee?: string
}

export interface LostItem {
  id: string
  item: string
  foundAt: string
  location: string
  roomId?: string
  foundBy: string
  status: 'held' | 'returned' | 'disposed'
  guestName?: string
  note?: string
  returnedAt?: string
}

export type StoreName = 'Main store' | 'Kitchen store' | 'Bar store' | 'Housekeeping store'
export const STORES: StoreName[] = ['Main store', 'Kitchen store', 'Bar store', 'Housekeeping store']

export interface StockItem {
  id: string
  name: string
  store: StoreName
  unit: string
  onHand: number
  par: number
  cost: number
  supplier: string
  category?: string
  expiry?: string
}

export type MovementKind = 'Received' | 'Issue' | 'Transfer' | 'Wastage' | 'Count' | 'Sale'

export interface StockMovement {
  id: string
  at: string
  date: string
  stockId: string
  item: string
  kind: MovementKind
  qty: number
  store: StoreName
  toStore?: StoreName
  note?: string
  by: string
  ref?: string
}

export interface PurchaseOrder {
  id: string
  number: string
  supplier: string
  lines: { stockId: string; name: string; qty: number; cost: number; received?: number }[]
  status: 'draft' | 'sent' | 'received' | 'cancelled'
  createdAt: string
  createdBy: string
  receivedAt?: string
  note?: string
}

export interface Expense {
  id: string
  date: string
  category: string
  description: string
  amount: number
  method: PayMethod
  supplier?: string
  by: string
  ref?: string
}

export interface CashierShift {
  id: string
  userId: string
  openedAt: string
  closedAt?: string
  float: number
  counted?: number
  expectedCash?: number
  variance?: number
  note?: string
}

export interface ServiceItem {
  id: string
  name: string
  category: 'Spa' | 'Gym' | 'Tour' | 'Transport' | 'Laundry' | 'Other'
  price: number
  duration?: number
  description?: string
  active: boolean
}

export interface ServiceBooking {
  id: string
  serviceId: string
  name: string
  resId?: string
  guestName: string
  date: string
  time: string
  price: number
  status: 'booked' | 'done' | 'cancelled'
  posted?: boolean
  createdAt: string
  by: string
}

export interface Hall {
  id: string
  name: string
  capacity: string
  rate: number
}

export type EventStatus = 'Enquiry' | 'Quote sent' | 'Tentative' | 'Contract signed' | 'Confirmed' | 'Cancelled'

export interface HotelEvent {
  id: string
  name: string
  client: string
  email?: string
  phone?: string
  hallId: string
  start: string
  days: number
  pax: number
  status: EventStatus
  value: number
  paid: number
  times: string
  menu: string
  setup: string
  av: string
  notes?: string
  createdAt: string
}

export interface RosterShift {
  id: string
  staffId: string
  date: string
  shift: 'Morning' | 'Afternoon' | 'Night' | 'Off'
}

export interface LeaveRequest {
  id: string
  staffId: string
  kind: 'Annual' | 'Sick' | 'Compassionate' | 'Unpaid'
  start: string
  end: string
  reason?: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  decidedBy?: string
}

export interface Incident {
  id: string
  staffId?: string
  date: string
  kind: 'Commendation' | 'Warning' | 'Incident'
  note: string
  by: string
}

export interface PayrollRun {
  id: string
  month: string
  lines: { staffId: string; name: string; basic: number; allowances: number; deductions: number; net: number }[]
  status: 'draft' | 'approved'
  createdAt: string
  createdBy: string
}

export interface Survey {
  id: string
  resId: string
  guestName: string
  at: string
  overall: number
  cleanliness: number
  service: number
  food: number
  comment?: string
}

export interface ChannelState {
  id: 'Booking.com' | 'Expedia' | 'Airbnb'
  connected: boolean
  commission: number
  mapping: Record<string, string>
  lastSync?: string
}

export interface StaffNote {
  id: string
  at: string
  by: string
  text: string
}

/* ── Settings ─────────────────────────────────────────────────────────────── */

export interface HotelProfile {
  name: string
  shortName: string
  tagline: string
  address: string
  city: string
  phone: string
  whatsapp: string
  email: string
  website: string
  tin: string
  rcNumber: string
  codePrefix: string
  checkInTime: string
  checkOutTime: string
  bank: { name: string; account: string; accountName: string }
  mapQuery: string
  social: { facebook?: string; instagram?: string; tiktok?: string }
}

/** A photo in the website's homepage gallery. */
export interface GalleryImage {
  id: string
  url: string
  alt: string
  caption?: string
}

/** A guest review shown on the homepage. */
export interface Testimonial {
  id: string
  name: string
  quote: string
  /** Where it came from, e.g. "Google review". */
  source?: string
  /** Photo URL; initials are shown when missing. */
  photo?: string
  rating?: number
}

export interface Settings {
  hotel: HotelProfile
  /** Homepage gallery, in display order. Missing means "use the defaults". */
  gallery?: GalleryImage[]
  /** Homepage guest reviews, in display order. Missing means "use the defaults". */
  testimonials?: Testimonial[]
  serviceRate: number
  vatRate: number
  /** Optional consumption / tourism levy, fraction of net. */
  levyRate: number
  businessDate: string
  lastAuditDate?: string
  weekendUplift: number
  ratePlans: RatePlanDef[]
  fees: { lateCheckout: number; earlyCheckin: number }
  permissions: Record<string, Role[]>
  approvals: { voidNeedsApproval: boolean; discountNeedsApproval: boolean; refundNeedsApproval: boolean }
  security: { sessionHours: number; idleMinutes: number; twoFactorRoles: Role[] }
  loyalty: { pointsPerThousand: number; nairaPerPoint: number }
  pos: { happyHour: { enabled: boolean; start: string; end: string; percent: number } }
  notifyEmail: string
  dailyReportEmail: boolean
}

/** Everything a signed-in staff device keeps in memory. */
export interface WorkingSet {
  settings: Settings
  roomTypes: RoomType[]
  rooms: Room[]
  reservations: Reservation[]
  guests: Guest[]
  charges: Charge[]
  payments: Payment[]
  tasks: Task[]
  tickets: PosTicket[]
  menu: MenuItem[]
  staff: StaffUser[]
  seasons: Season[]
  dayRules: Record<string, DayRule>
  promos: Promo[]
  companies: Company[]
  requests: GuestRequest[]
  maintenance: MaintenanceTicket[]
  groups: Group[]
  waitlist: WaitlistEntry[]
  services: ServiceItem[]
  serviceBookings: ServiceBooking[]
  shifts: CashierShift[]
  counters: { reservation: number; check: number; invoice: number }
}

export type CollectionKey = Exclude<keyof WorkingSet, 'settings' | 'dayRules' | 'counters'>
