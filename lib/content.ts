/* Copy for the public website, based on the facts supplied by hotel management.
   Images live in /public/images. */

export const NAV = [
  { href: '/', label: 'Home' },
  { href: '/rooms', label: 'Rooms & Suites' },
  { href: '/services', label: 'Our Services' },
  { href: '/about', label: 'About Us' },
  { href: '/contact', label: 'Contact Us' },
]

export const HIGHLIGHTS = [
  { value: '34', label: 'Rooms & suites' },
  { value: '5', label: 'Room categories' },
  { value: '24/7', label: 'Electricity & reception' },
  { value: 'Free', label: 'Breakfast, Wi-Fi & parking' },
]

/** Headline figures for the homepage metrics band. `value` counts up; `suffix` follows it. */
export const METRICS = [
  { value: 250, suffix: '+', label: 'Bookings every month' },
  { value: 50, suffix: '+', label: 'Guests welcomed daily' },
  { value: 95, suffix: '%', label: 'Positive guest feedback' },
  { value: 24, suffix: '/7', label: 'Power, security & service' },
]

export const DINING = [
  { name: 'Breakfast', kind: 'Complimentary', hours: '7:00 AM – 10:00 AM daily', body: 'Breakfast is included for every staying guest, served each morning before you head out into Lagos.', image: '/images/serena/lounge.png' },
  { name: 'VIP restaurant & bar', kind: 'Dining & drinks', hours: 'Ask at reception', body: 'A more private setting for a quiet dinner, a business meal or drinks with friends.', image: '/images/serena/reception.png' },
  { name: 'Outdoor bar', kind: 'Drinks in the open air', hours: 'Ask at reception', body: 'Relax in the evening breeze with a cold drink and good company.', image: '/images/serena/exterior.jpg' },
]

export const SERVICES = [
  { id: 'dining', title: 'Restaurant & bars', body: 'Our restaurant, the VIP restaurant and bar, and the outdoor bar, with complimentary breakfast every morning from 7:00 to 10:00 AM.', image: '/images/serena/lounge.png' },
  { id: 'spa', title: 'Spa', body: 'Unwind with a treatment at our spa. Ask at reception for the menu and prices.', image: '/images/serena/bedroom.png' },
  { id: 'laundry', title: '24-hour laundry', body: 'Clothes washed, pressed and returned quickly, any time of day or night.', image: '/images/serena/reception.png' },
  { id: 'events', title: 'Boardroom', body: 'A private boardroom for meetings, interviews and training sessions, with refreshments from our kitchen.', image: '/images/serena/boardroom.jpg' },
  { id: 'transport', title: 'Airport pickup & drop-off', body: 'Tell us your flight and we will meet you at the airport, or take you there when it is time to go.', image: '/images/serena/exterior.jpg' },
]

/** The hotel's core facilities, shown on the homepage and the services page. */
export const FACILITIES = [
  { icon: 'breakfast', title: 'Complimentary breakfast', body: 'Breakfast is on us every morning, served from 7:00 to 10:00 AM.' },
  { icon: 'power', title: '24-hour electricity', body: 'Uninterrupted power, so the AC, lights and Wi-Fi keep running day and night.' },
  { icon: 'wifi', title: 'Free Wi-Fi', body: 'Free Wi-Fi throughout the hotel, for work calls, streaming and staying in touch.' },
  { icon: 'security', title: 'CCTV security', body: 'Round-the-clock CCTV and a reception that checks every visitor, for your peace of mind.' },
  { icon: 'parking', title: 'Free parking', body: 'Secure parking on site at no charge, so arriving by car is easy.' },
  { icon: 'laundry', title: '24-hour laundry', body: 'Clothes washed, pressed and returned quickly, whenever you need it.' },
] as const

export const SMALL_SERVICES = [
  { title: 'Open 24 hours', body: 'Reception is open around the clock, whatever time you arrive.' },
  { title: 'Every room', body: 'Air conditioning, TV, private bathroom, mini fridge, wardrobe and intercom.' },
  { title: 'Executive extras', body: 'Executive Deluxe and Executive Suite add a bathrobe, slippers, an electric kettle and tea cups.' },
  { title: 'Paying', body: 'Pay online through Paystack when you book. Walk-in guests can pay at the hotel by cash or POS.' },
]

export const ABOUT = {
  story: [
    'Serena Hotel & Suites is a 3-star hotel in Cele Okota, Lagos, built on a simple idea: that a good hotel is measured by how it makes people feel.',
    'Our 32 rooms, across five categories from the Classic Room to the Executive Suite, are comfortable, air-conditioned and powered around the clock. Breakfast, Wi-Fi and parking are on us.',
    'We welcome business travellers, families and returning friends from across Nigeria and beyond. Our promise to each of them is the same: warm Nigerian hospitality, done properly.',
  ],
  values: [
    { title: 'Warmth first', body: 'We greet you by name, remember what you like, and treat every request as our own.' },
    { title: 'Quiet comfort', body: 'Calm rooms, reliable power and service that is there when you need it and invisible when you don’t.' },
    { title: 'Safe and secure', body: 'CCTV around the clock, and every visitor checked in at reception with your approval.' },
    { title: 'Doing it right', body: 'Clear prices, clear policies, and a team that keeps its word.' },
  ],
}

export const FAQ = [
  { q: 'What time are check-in and check-out?', a: 'Check-in is from 1:00 PM and check-out is by 12:00 PM (noon).' },
  { q: 'What do I need to check in?', a: 'Every guest must show valid identification at check-in: a National Identification Card, Driver’s Licence, International Passport or other valid government-issued ID.' },
  { q: 'How many guests can stay in a room?', a: 'Every room accommodates a maximum of two (2) guests.' },
  { q: 'Is breakfast included?', a: 'Yes. Breakfast is complimentary for staying guests and is served daily from 7:00 AM to 10:00 AM.' },
  { q: 'How do I pay?', a: 'When you book online you can pay now through Paystack, or reserve and pay in full before your reservation’s deadline. A reservation is guaranteed only once it is paid. Walk-in guests can pay at the hotel by cash or POS.' },
  { q: 'Can I cancel my booking?', a: 'Payments are non-refundable. If you cancel before the 1:00 PM check-in time on your arrival day, we will move your stay to another date, subject to availability. A cancellation after 1:00 PM on the arrival day is treated as a no-show. See our hotel policies for full details.' },
  { q: 'Can visitors come to my room?', a: 'Visitors must report to reception, who will contact you to confirm. Once you approve, they can wait in the lobby or come to your room, subject to hotel regulations.' },
  { q: 'Do you offer airport transfers?', a: 'Yes. Add an airport pickup or drop-off when you book, or ask reception.' },
  { q: 'Is there parking?', a: 'Yes, parking is free for staying guests.' },
]
