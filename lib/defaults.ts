import { DEFAULT_PERMISSIONS } from './permissions'
import type { GalleryImage, Testimonial, Hall, MenuItem, RatePlanDef, RoomType, ServiceItem, Settings, StockItem } from './types'

/* Starting configuration written by the seed. Everything here is editable in the app
   afterwards (Settings, Rooms & rates, Menu, Inventory), so these are only defaults. */

export const DEFAULT_HOTEL: Settings['hotel'] = {
  name: 'Serena Hotel and Suites',
  shortName: 'Serena',
  tagline: 'Okota, Lagos',
  address: '48 Asoge Street, Cele Okota, Lagos',
  city: 'Lagos',
  phone: '+234 810 419 0004',
  whatsapp: '+234 810 419 0004',
  email: 'serenahotelandsuites@gmail.com',
  website: 'serenahotelandsuites.ng',
  tin: '21874563-0001',
  rcNumber: 'RC 1482297',
  codePrefix: 'SH',
  checkInTime: '14:00',
  checkOutTime: '12:00',
  bank: { name: 'Zenith Bank', account: '1014 882 731', accountName: 'Serena Hotel and Suites Ltd' },
  mapQuery: '48 Asoge Street, Cele Okota, Lagos',
  social: { instagram: 'https://instagram.com/', facebook: 'https://facebook.com/', x: 'https://x.com/', tripadvisor: 'https://tripadvisor.com/' },
}

/** The five photos the homepage gallery starts with. Managed in Settings → Website gallery. */
export const DEFAULT_GALLERY: GalleryImage[] = [
  { id: 'g1', url: '/images/serena/lounge.png', alt: 'The guest lounge, with sofas, artwork and a chandelier', caption: 'The lounge' },
  { id: 'g2', url: '/images/serena/exterior.jpg', alt: 'The hotel building on Asoge Street, Cele Okota', caption: 'Welcome to Serena' },
  { id: 'g3', url: '/images/serena/reception.png', alt: 'The front desk at reception', caption: 'Reception' },
  { id: 'g4', url: '/images/serena/bedroom.png', alt: 'A guest room with a work desk and TV', caption: 'Our rooms' },
  { id: 'g5', url: '/images/serena/boardroom.jpg', alt: 'The meeting room, set for a board meeting', caption: 'The meeting room' },
]

/** Guest reviews the homepage starts with. Managed in Settings → Guest reviews. */
export const DEFAULT_TESTIMONIALS: Testimonial[] = [
  { id: 't1', name: 'Godson Chibike', source: 'Google review', rating: 5, quote: 'This hotel is nice, with good rooms and the AC in good condition. It’s close to a major road, ideal for anyone who needs to travel or reach the airport route.' },
  { id: 't2', name: 'Chidinma Ezeuwa', source: 'Google review', rating: 5, quote: 'A nice hotel within reach and very pocket-friendly. Very spacious, with a good reception and well-trained staff, and rooms at different prices to suit your needs.' },
  { id: 't3', name: 'Fidelis Abiahu', source: 'Google review', rating: 5, quote: 'It was a beautiful experience. I really enjoyed my stay. The room was very neat and so was the bedding. It was a great time, and I will surely return.' },
  { id: 't4', name: 'Eboh Emmanuel', source: 'Google review', rating: 5, quote: 'Nice hotel with 100% security, nice rooms, gorgeous looks and clever attendants. In fact, if you’re not there, you’re missing a lot.' },
  { id: 't5', name: 'Samuel Okechukwu', source: 'Google review', rating: 5, quote: 'The place is really good 👍. Considering the amount they charge, I recommend them to anyone around that axis.' },
  { id: 't6', name: 'Noble Agbaso', source: 'Google review', rating: 5, quote: 'Great outdoor and parking space, and the prices are fair. The rooms are good and well spaced, the bathrooms are very clean, and there’s 24-hour electricity with AC that works all through.' },
]

export const DEFAULT_RATE_PLANS: RatePlanDef[] = [
  { id: 'RO', name: 'Room only', kind: 'fixed', value: 0, description: 'The room, with free Wi-Fi and gym access.', online: true },
  { id: 'BB', name: 'Bed & breakfast', kind: 'fixed', value: 12000, description: 'Buffet breakfast for two at The Terrace.', online: true },
  { id: 'CORP', name: 'Corporate', kind: 'percent', value: -15, description: 'Negotiated rate for contracted companies.', online: false },
  { id: 'LONG', name: 'Long stay', kind: 'percent', value: -20, description: 'Seven nights or more, with weekly laundry.', online: true, minNights: 7 },
]

export const ROOM_TYPES_DEFAULT: RoomType[] = [
  {
    id: 'CLS',
    name: 'Classic Room',
    rate: 45000,
    capacity: 2,
    bed: 'Queen bed',
    size: 24,
    view: 'City view',
    amenities: ['Air conditioning', 'Fast Wi-Fi', '43" smart TV', 'Work desk', 'Rain shower', 'Tea & coffee'],
    description: 'A calm, well-planned room for short business stays, with a queen bed, a proper desk and a walk-in rain shower.',
    image: '/images/rooms/classic.jpg',
    sort: 1,
  },
  {
    id: 'DLX',
    name: 'Deluxe Room',
    rate: 60000,
    capacity: 2,
    bed: 'King bed',
    size: 30,
    view: 'City view',
    amenities: ['Air conditioning', 'Fast Wi-Fi', '50" smart TV', 'Minibar', 'Nespresso machine', 'Rain shower'],
    description: 'More space and a king bed, finished in warm oak and brass, with a seating corner by the window.',
    image: '/images/rooms/deluxe.jpg',
    sort: 2,
  },
  {
    id: 'SDX',
    name: 'Super Deluxe Room',
    rate: 80000,
    capacity: 3,
    bed: 'King bed + daybed',
    size: 36,
    view: 'Partial lagoon view',
    amenities: ['Partial lagoon view', 'Minibar', 'Bathtub', 'Nespresso machine', 'Daybed', 'Bathrobes & slippers'],
    description: 'A generous room on the upper floors with a deep bathtub, a daybed and partial views across the lagoon.',
    image: '/images/rooms/super-deluxe.jpg',
    sort: 3,
  },
  {
    id: 'EDX',
    name: 'Executive Deluxe',
    rate: 110000,
    capacity: 3,
    bed: 'King bed',
    size: 42,
    view: 'Lagoon view',
    amenities: ['Lagoon view', 'Executive lounge access', 'Separate work area', 'Bathtub & rain shower', 'Minibar', 'Evening turndown'],
    description: 'Lagoon views, a separate work area and access to the executive lounge for breakfast and evening drinks.',
    image: '/images/rooms/executive-deluxe.jpg',
    sort: 4,
  },
  {
    id: 'EXS',
    name: 'Executive Suite',
    rate: 160000,
    capacity: 4,
    bed: 'King bed + sofa bed',
    size: 64,
    view: 'Panoramic lagoon view',
    amenities: ['Separate living room', 'Panoramic lagoon view', 'Executive lounge access', 'Guaranteed late check-out', 'Butler on call', 'Bose sound system'],
    description: 'A separate living room and bedroom on the top floor, with panoramic lagoon views, butler service and guaranteed late check-out.',
    image: '/images/rooms/executive-suite.jpg',
    sort: 5,
  },
]

/** Physical inventory from the reception room list. */
export const HOTEL_ROOMS = [10, 10, 10, 4].flatMap((count, i) =>
  Array.from({ length: count }, (_, n) => ({ floor: i + 1, number: String((i + 1) * 100 + n + 1) })),
)

export function defaultSettings(today: string): Settings {
  return {
    hotel: DEFAULT_HOTEL,
    gallery: DEFAULT_GALLERY,
    testimonials: DEFAULT_TESTIMONIALS,
    serviceRate: 0.1,
    vatRate: 0.075,
    levyRate: 0,
    businessDate: today,
    weekendUplift: 0.1,
    ratePlans: DEFAULT_RATE_PLANS,
    cancellation: { freeHours: 48, feeNights: 1 },
    fees: { lateCheckout: 25000, earlyCheckin: 15000 },
    permissions: structuredClone(DEFAULT_PERMISSIONS),
    approvals: { voidNeedsApproval: true, discountNeedsApproval: true, refundNeedsApproval: true },
    security: { sessionHours: 12, idleMinutes: 30, twoFactorRoles: ['manager', 'frontdesk', 'accountant'] },
    loyalty: { pointsPerThousand: 1, nairaPerPoint: 100 },
    pos: { happyHour: { enabled: true, start: '17:00', end: '19:00', percent: 20 } },
    notifyEmail: process.env.HOTEL_NOTIFY_EMAIL || DEFAULT_HOTEL.email,
    dailyReportEmail: true,
  }
}

export const MENU_DEFAULT: Omit<MenuItem, 'active'>[] = [
  { id: 'm1', name: 'Jollof rice & grilled chicken', category: 'Mains', station: 'Kitchen', price: 9500, recipe: [{ stockId: 'st6', qty: 0.01 }, { stockId: 'st8', qty: 0.4 }] },
  { id: 'm2', name: 'Fried rice & turkey', category: 'Mains', station: 'Kitchen', price: 10500, recipe: [{ stockId: 'st6', qty: 0.01 }] },
  { id: 'm3', name: 'Pounded yam & egusi', category: 'Mains', station: 'Kitchen', price: 11000 },
  { id: 'm4', name: 'Grilled croaker & plantain', category: 'Mains', station: 'Kitchen', price: 18500, recipe: [{ stockId: 'st9', qty: 0.6 }] },
  { id: 'm5', name: 'Wagyu burger & fries', category: 'Mains', station: 'Kitchen', price: 16000 },
  { id: 'm6', name: 'Seafood okra', category: 'Mains', station: 'Kitchen', price: 14500 },
  { id: 'm7', name: 'Club sandwich', category: 'Light bites', station: 'Kitchen', price: 8500 },
  { id: 'm8', name: 'Peppered snail', category: 'Light bites', station: 'Kitchen', price: 9000 },
  { id: 'm9', name: 'Chicken suya platter', category: 'Light bites', station: 'Kitchen', price: 7500, recipe: [{ stockId: 'st8', qty: 0.3 }] },
  { id: 'm10', name: 'Goat meat pepper soup', category: 'Soups', station: 'Kitchen', price: 7000 },
  { id: 'm11', name: 'Catfish pepper soup', category: 'Soups', station: 'Kitchen', price: 8500 },
  { id: 'm12', name: 'Star lager 60cl', category: 'Beer', station: 'Bar', price: 2500, recipe: [{ stockId: 'st1', qty: 1 }] },
  { id: 'm13', name: 'Heineken 60cl', category: 'Beer', station: 'Bar', price: 3000, recipe: [{ stockId: 'st2', qty: 1 }] },
  { id: 'm14', name: 'Guinness stout', category: 'Beer', station: 'Bar', price: 2800, recipe: [{ stockId: 'st3', qty: 1 }] },
  { id: 'm15', name: 'Chapman', category: 'Mocktails', station: 'Bar', price: 4500 },
  { id: 'm16', name: 'Zobo spritz', category: 'Mocktails', station: 'Bar', price: 4500 },
  { id: 'm17', name: 'Coke / Fanta / Sprite', category: 'Soft drinks', station: 'Bar', price: 1500 },
  { id: 'm18', name: 'Still water 75cl', category: 'Soft drinks', station: 'Bar', price: 1000 },
  { id: 'm19', name: 'Fresh orange juice', category: 'Soft drinks', station: 'Bar', price: 3500 },
  { id: 'm20', name: 'Hennessy VS (shot)', category: 'Spirits', station: 'Bar', price: 6500, recipe: [{ stockId: 'st4', qty: 0.04 }] },
  { id: 'm21', name: 'Glass of house red', category: 'Wine', station: 'Bar', price: 6000 },
  { id: 'm22', name: 'Moët & Chandon (bottle)', category: 'Wine', station: 'Bar', price: 95000 },
]

export const SERVICES_DEFAULT: Omit<ServiceItem, 'active'>[] = [
  { id: 'sv1', name: 'Signature massage (60 min)', category: 'Spa', price: 35000, duration: 60, description: 'Full-body massage with shea butter and lemongrass oil.' },
  { id: 'sv2', name: 'Deep-tissue massage (90 min)', category: 'Spa', price: 48000, duration: 90 },
  { id: 'sv3', name: 'Facial & scalp ritual', category: 'Spa', price: 28000, duration: 50 },
  { id: 'sv4', name: 'Personal training session', category: 'Gym', price: 15000, duration: 60 },
  { id: 'sv5', name: 'Day pass (non-resident)', category: 'Gym', price: 10000 },
  { id: 'sv6', name: 'Lekki Conservation Centre tour', category: 'Tour', price: 45000, duration: 240 },
  { id: 'sv7', name: 'Lagos art & food walk', category: 'Tour', price: 38000, duration: 180 },
  { id: 'sv8', name: 'Airport pickup (MMIA)', category: 'Transport', price: 35000 },
  { id: 'sv9', name: 'Chauffeur, half day', category: 'Transport', price: 60000, duration: 240 },
  { id: 'sv10', name: 'Express laundry (per item)', category: 'Laundry', price: 2500 },
]

export const STOCK_DEFAULT: Omit<StockItem, 'onHand'>[] = [
  { id: 'st1', name: 'Star lager 60cl', store: 'Bar store', unit: 'bottle', par: 48, cost: 1250, supplier: 'Beverage distributor, Ikeja', category: 'Beer' },
  { id: 'st2', name: 'Heineken 60cl', store: 'Bar store', unit: 'bottle', par: 48, cost: 1500, supplier: 'Beverage distributor, Ikeja', category: 'Beer' },
  { id: 'st3', name: 'Guinness stout', store: 'Bar store', unit: 'bottle', par: 36, cost: 1400, supplier: 'Beverage distributor, Ikeja', category: 'Beer' },
  { id: 'st4', name: 'Hennessy VS 70cl', store: 'Bar store', unit: 'bottle', par: 6, cost: 58000, supplier: 'Wine & spirits wholesaler', category: 'Spirits' },
  { id: 'st5', name: 'Still water 75cl', store: 'Bar store', unit: 'pack of 12', par: 20, cost: 3200, supplier: 'Water depot, Lekki', category: 'Soft drinks' },
  { id: 'st6', name: 'Basmati rice', store: 'Kitchen store', unit: 'bag (25kg)', par: 6, cost: 82000, supplier: 'Mile 12 market', category: 'Dry goods' },
  { id: 'st7', name: 'Vegetable oil', store: 'Kitchen store', unit: 'keg (25L)', par: 4, cost: 74000, supplier: 'Mile 12 market', category: 'Dry goods' },
  { id: 'st8', name: 'Chicken (whole, frozen)', store: 'Kitchen store', unit: 'kg', par: 40, cost: 5200, supplier: 'Poultry cold room, Ikorodu', category: 'Protein' },
  { id: 'st9', name: 'Croaker fish', store: 'Kitchen store', unit: 'kg', par: 15, cost: 7800, supplier: 'Fish market, Epe', category: 'Protein' },
  { id: 'st10', name: 'Tomato paste', store: 'Kitchen store', unit: 'carton', par: 4, cost: 21500, supplier: 'Mile 12 market', category: 'Dry goods' },
  { id: 'st11', name: 'Guest toiletry kits', store: 'Housekeeping store', unit: 'kit', par: 120, cost: 2200, supplier: 'HotelPro Supplies', category: 'Amenities' },
  { id: 'st12', name: 'Bath towels', store: 'Housekeeping store', unit: 'piece', par: 400, cost: 8500, supplier: 'HotelPro Supplies', category: 'Linen' },
  { id: 'st13', name: 'Bed sheets (king)', store: 'Housekeeping store', unit: 'set', par: 250, cost: 16000, supplier: 'HotelPro Supplies', category: 'Linen' },
  { id: 'st14', name: 'Toilet rolls', store: 'Housekeeping store', unit: 'pack of 10', par: 40, cost: 4500, supplier: 'Lagos wholesale', category: 'Amenities' },
  { id: 'st15', name: 'Room freshener', store: 'Housekeeping store', unit: 'can', par: 24, cost: 2600, supplier: 'Lagos wholesale', category: 'Amenities' },
  { id: 'st16', name: 'Printer paper (A4)', store: 'Main store', unit: 'ream', par: 20, cost: 6500, supplier: 'Office supplies, Ikeja', category: 'Office' },
  { id: 'st17', name: 'Thermal receipt rolls 80mm', store: 'Main store', unit: 'roll', par: 50, cost: 900, supplier: 'POS supplies, Computer Village', category: 'Office' },
]

export const HALLS_DEFAULT: Hall[] = [
  { id: 'h1', name: 'Lagoon Ballroom', capacity: '300 banquet · 450 theatre', rate: 1800000 },
  { id: 'h2', name: 'Palm Room', capacity: '60 classroom · 90 theatre', rate: 450000 },
  { id: 'h3', name: 'The Boardroom', capacity: '16 boardroom', rate: 150000 },
]

export const EXPENSE_CATEGORIES = ['Food & beverage purchases', 'Utilities (power, diesel, water)', 'Salaries & wages', 'Repairs & maintenance', 'Marketing', 'OTA commission', 'Bank charges', 'Supplies', 'Rent & rates', 'Other']

export const ID_TYPES = ['International passport', 'NIN slip', "Driver's licence", "Voter's card", 'Company ID', 'Residence permit']

export const INSPECTION_CHECKLIST = [
  'Bed made, linen fresh',
  'Bathroom cleaned and dry',
  'Towels and toiletries replaced',
  'Minibar checked and restocked',
  'AC, TV and lights working',
  'Floors vacuumed, surfaces dusted',
  'Windows and mirrors spotless',
]
