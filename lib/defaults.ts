import { DEFAULT_PERMISSIONS } from './permissions'
import type { GalleryImage, Testimonial, MenuItem, RatePlanDef, RoomType, ServiceItem, Settings, StockItem } from './types'

/* Starting configuration written by the seed. Everything here is editable in the app
   afterwards (Settings, Rooms & rates, Menu, Inventory), so these are only defaults. */

export const DEFAULT_HOTEL: Settings['hotel'] = {
  name: 'Serena Hotel & Suites',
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
  checkInTime: '13:00',
  checkOutTime: '12:00',
  bank: { name: 'Zenith Bank', account: '1014 882 731', accountName: 'Serena Hotel & Suites Ltd' },
  mapQuery: '48 Asoge Street, Cele Okota, Lagos',
  // Facebook "Serena Hotel & Suites" and Instagram "Serena Hotel": profile links to follow from management.
  social: { tiktok: 'https://www.tiktok.com/@serenahotel_suites' },
}

/** The five photos the homepage gallery starts with. Managed in Settings → Website gallery. */
const originalGallery: GalleryImage[] = [
  { id: 'g1', url: '/images/serena/lounge.png', alt: 'The guest lounge, with sofas, artwork and a chandelier', caption: 'The lounge' },
  { id: 'g2', url: '/images/serena/exterior.jpg', alt: 'The hotel building on Asoge Street, Cele Okota', caption: 'Welcome to Serena' },
  { id: 'g3', url: '/images/serena/reception.png', alt: 'The front desk at reception', caption: 'Reception' },
  { id: 'g4', url: '/images/serena/bedroom.png', alt: 'A guest room with a work desk and TV', caption: 'Our rooms' },
  { id: 'g5', url: '/images/serena/boardroom.jpg', alt: 'The meeting room, set for a board meeting', caption: 'The meeting room' },
]

export const DEFAULT_GALLERY: GalleryImage[] = [
  originalGallery[1],
  { id: 'room-classic', url: '/images/rooms/classic.jpg', alt: 'Classic at Serena Hotel & Suites', caption: 'Classic' },
  { id: 'room-deluxe', url: '/images/rooms/deluxe.jpg', alt: 'Deluxe at Serena Hotel & Suites', caption: 'Deluxe' },
  { id: 'room-super-deluxe', url: '/images/rooms/super-deluxe.jpg', alt: 'Super Deluxe at Serena Hotel & Suites', caption: 'Super Deluxe' },
  { id: 'room-executive-deluxe', url: '/images/rooms/executive-deluxe.jpg', alt: 'Executive Deluxe at Serena Hotel & Suites', caption: 'Executive Deluxe' },
  { id: 'room-executive-suite', url: '/images/rooms/executive-suite.jpg', alt: 'Executive Suite at Serena Hotel & Suites', caption: 'Executive Suite' },
  { id: 'bar', url: '/images/bar.jpg', alt: 'The bar and lounge seating', caption: 'Bar' },
  { id: 'spa', url: '/images/spa.jpg', alt: 'The spa treatment room', caption: 'Spa' },
  originalGallery[4],
]

export function siteGallery(saved?: GalleryImage[]) {
  // Upgrade only the original seed, preserving staff edits and intentionally empty galleries.
  if (!saved || (saved.length === originalGallery.length && originalGallery.every(({ id, url, alt, caption }, i) =>
    saved[i].id === id && saved[i].url === url && saved[i].alt === alt && saved[i].caption === caption
  ))) return DEFAULT_GALLERY
  return saved
}

/** Guest reviews the homepage starts with. Managed in Settings → Guest reviews. */
export const DEFAULT_TESTIMONIALS: Testimonial[] = [
  { id: 't1', name: 'Godson Chibike', source: 'Google review', rating: 5, quote: 'This hotel is nice, with good rooms and the AC in good condition. It’s close to a major road, ideal for anyone who needs to travel or reach the airport route.' },
  { id: 't2', name: 'Chidinma Ezeuwa', source: 'Google review', rating: 5, quote: 'A nice hotel within reach and very pocket-friendly. Very spacious, with a good reception and well-trained staff, and rooms at different prices to suit your needs.' },
  { id: 't3', name: 'Fidelis Abiahu', source: 'Google review', rating: 5, quote: 'It was a beautiful experience. I really enjoyed my stay. The room was very neat and so was the bedding. It was a great time, and I will surely return.' },
  { id: 't4', name: 'Eboh Emmanuel', source: 'Google review', rating: 5, quote: 'Nice hotel with 100% security, nice rooms, gorgeous looks and clever attendants. In fact, if you’re not there, you’re missing a lot.' },
  { id: 't5', name: 'Samuel Okechukwu', source: 'Google review', rating: 5, quote: 'The place is really good 👍. Considering the amount they charge, I recommend them to anyone around that axis.' },
  { id: 't6', name: 'Noble Agbaso', source: 'Google review', rating: 5, quote: 'Great outdoor and parking space, and the prices are fair. The rooms are good and well spaced, the bathrooms are very clean, and there’s 24-hour electricity with AC that works all through.' },
]

/** Breakfast is complimentary for every staying guest, so there is no separate breakfast rate. */
export const DEFAULT_RATE_PLANS: RatePlanDef[] = [
  { id: 'RO', name: 'Standard rate', kind: 'fixed', value: 0, description: 'Complimentary breakfast (7:00–10:00 AM), free Wi-Fi and free parking.', online: true },
  { id: 'CORP', name: 'Corporate', kind: 'percent', value: -15, description: 'Negotiated rate for contracted companies.', online: false },
  { id: 'LONG', name: 'Long stay', kind: 'percent', value: -20, description: 'Seven nights or more, agreed with the front desk.', online: false, minNights: 7 },
]

/** In every room. */
export const ROOM_AMENITIES = ['Air conditioning', 'TV', 'Private bathroom', 'Mini fridge', 'Wardrobe', 'Intercom']
/** Executive Deluxe and Executive Suite also have these. */
export const EXECUTIVE_AMENITIES = ['Bathrobe', 'Slippers', 'Electric kettle', 'Tea cups']

/*
 * Rates, room counts and descriptions supplied by management. Every room sleeps up to two guests.
 * Rates are direct-booking rates, per room per night. Bed type, size and view are left blank until
 * management supplies them (they are hidden on the website when blank). Photos are placeholders.
 */
export const ROOM_TYPES_DEFAULT: RoomType[] = [
  {
    id: 'CLS',
    name: 'Classic Room',
    rate: 35000,
    capacity: 2,
    amenities: ROOM_AMENITIES,
    description: 'Our Classic Room offers a comfortable and welcoming environment for guests seeking a relaxing stay. The room is equipped with air conditioning, television, a private bathroom and a mini refrigerator. Designed to provide essential comfort and convenience throughout your stay.',
    image: '/images/rooms/classic.jpg',
    sort: 1,
  },
  {
    id: 'DLX',
    name: 'Deluxe Room',
    rate: 38000,
    capacity: 2,
    amenities: ROOM_AMENITIES,
    description: 'Our Deluxe Room provides a pleasant and relaxing accommodation experience, combining comfort and convenience. It features air conditioning, television, a private bathroom and a mini refrigerator, making it suitable for guests seeking a comfortable stay.',
    image: '/images/rooms/deluxe.jpg',
    sort: 2,
  },
  {
    id: 'SDX',
    name: 'Super Deluxe Room',
    rate: 40000,
    capacity: 2,
    amenities: ROOM_AMENITIES,
    description: 'Enjoy a comfortable and inviting atmosphere in our Super Deluxe Room. The room comes equipped with air conditioning, television, a private bathroom and a mini refrigerator to ensure a convenient and enjoyable stay.',
    image: '/images/rooms/super-deluxe.jpg',
    sort: 3,
  },
  {
    id: 'EDX',
    name: 'Executive Deluxe',
    rate: 45000,
    capacity: 2,
    amenities: [...ROOM_AMENITIES, ...EXECUTIVE_AMENITIES],
    description: 'Our Executive Deluxe Room offers enhanced comfort and convenience for guests seeking an elevated accommodation experience. In addition to air conditioning, television, a private bathroom and a mini refrigerator, the room comes with a bathrobe, electric kettle and tea cup for added comfort.',
    image: '/images/rooms/executive-deluxe.jpg',
    sort: 4,
  },
  {
    id: 'EXS',
    name: 'Executive Suite',
    rate: 65000,
    capacity: 2,
    amenities: ['Separate bedroom and living room', 'Jacuzzi', ...ROOM_AMENITIES, ...EXECUTIVE_AMENITIES],
    description: 'Experience additional space, luxury and comfort in our Executive Suite, featuring a separate bedroom and living room, as well as a jacuzzi for a relaxing experience. The suite is equipped with air conditioning, television, a private bathroom, a mini refrigerator, bathrobe, electric kettle and tea cup, providing guests with a comfortable and enjoyable stay.',
    image: '/images/rooms/executive-suite.jpg',
    sort: 5,
  },
]

/**
 * Rooms per category: 32 in total. Numbered one category per floor (101–111, 201–210, …) until the
 * hotel's real room numbers are entered in Rooms & rates.
 */
export const ROOM_COUNTS: Record<string, number> = { CLS: 11, DLX: 10, SDX: 7, EDX: 2, EXS: 2 }
export const TOTAL_ROOMS = Object.values(ROOM_COUNTS).reduce((a, b) => a + b, 0)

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

/** Paid services. Prices are placeholders until management confirms them (Services page). */
export const SERVICES_DEFAULT: Omit<ServiceItem, 'active'>[] = [
  { id: 'sv1', name: 'Massage (60 min)', category: 'Spa', price: 35000, duration: 60 },
  { id: 'sv2', name: 'Massage (90 min)', category: 'Spa', price: 48000, duration: 90 },
  { id: 'sv8', name: 'Airport pickup', category: 'Transport', price: 35000, description: 'A driver meets you at the airport and brings you to the hotel.' },
  { id: 'sv9', name: 'Airport drop-off', category: 'Transport', price: 35000, description: 'A driver takes you from the hotel to the airport.' },
  { id: 'sv10', name: 'Laundry (per item)', category: 'Laundry', price: 2500, description: 'Available 24 hours.' },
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

export const EXPENSE_CATEGORIES = ['Food & beverage purchases', 'Utilities (power, diesel, water)', 'Salaries & wages', 'Repairs & maintenance', 'Marketing', 'OTA commission', 'Bank charges', 'Supplies', 'Rent & rates', 'Other']

/** Valid government-issued ID, required from every guest at check-in. */
export const ID_TYPES = ['National ID card (NIN)', "Driver's licence", 'International passport', "Voter's card", 'Residence permit', 'Other government-issued ID']

export const INSPECTION_CHECKLIST = [
  'Bed made, linen fresh',
  'Bathroom cleaned and dry',
  'Towels and toiletries replaced',
  'Mini fridge clean and working',
  'AC, TV, intercom and lights working',
  'Floors vacuumed, surfaces dusted',
  'Windows and mirrors spotless',
]
