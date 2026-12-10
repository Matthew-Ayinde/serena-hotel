/* Placeholder copy for the public website. Written for a 3-star hotel in
   Okota, Lagos; replace freely. Images live in /public/images. */

export const NAV = [
  { href: '/', label: 'Home' },
  { href: '/rooms', label: 'Rooms & Suites' },
  { href: '/services', label: 'Our Services' },
  { href: '/about', label: 'About Us' },
  { href: '/contact', label: 'Contact Us' },
]

export const HIGHLIGHTS = [
  { value: '150', label: 'Rooms & suites' },
  { value: '5', label: 'Room categories' },
  { value: '24/7', label: 'Concierge & in-room dining' },
  { value: '450', label: 'Guests in the Lagoon Ballroom' },
]

/** Headline figures for the homepage metrics band. `value` counts up; `suffix` follows it. */
export const METRICS = [
  { value: 250, suffix: '+', label: 'Bookings every month' },
  { value: 50, suffix: '+', label: 'Guests welcomed daily' },
  { value: 95, suffix: '%', label: 'Positive guest feedback' },
  { value: 10, suffix: '+', label: 'Awards & honours' },
]

export const DINING = [
  { name: 'The Terrace', kind: 'All-day dining', hours: '06:30 – 23:00', body: 'A sunlit terrace above the lagoon serving Nigerian classics, grills and a celebrated breakfast buffet. Jollof is cooked over wood, the way it should be.', image: '/images/serena/lounge.png' },
  { name: 'Lagoon Bar', kind: 'Cocktails & small plates', hours: '12:00 – 01:00', body: 'Zobo spritz, palm-wine sours and a long list of single malts, with suya, peppered snail and live highlife on Friday nights.', image: '/images/serena/exterior.jpg' },
  { name: 'In-room dining', kind: 'Around the clock', hours: '24 hours', body: 'The full Terrace menu, delivered to your door within 30 minutes, day or night.', image: '/images/serena/bedroom.png' },
]

export const SERVICES = [
  { id: 'dining', title: 'Restaurants & bars', body: 'The Terrace for all-day dining, the Lagoon Bar for evenings, and in-room dining around the clock.', image: '/images/serena/lounge.png' },
  { id: 'spa', title: 'Serena Spa', body: 'Six treatment rooms, a steam room and a menu rooted in West African botanicals: shea, baobab, lemongrass and black soap.', image: '/images/serena/bedroom.png' },
  { id: 'fitness', title: 'Fitness centre', body: 'Open 24 hours, with Technogym equipment, free weights and personal trainers on request.', image: '/images/serena/reception.png' },
  { id: 'pool', title: 'Pool & sun deck', body: 'A heated infinity pool with cabanas, towel service and light lunches from the Lagoon Bar.', image: '/images/serena/exterior.jpg' },
  { id: 'events', title: 'Weddings, meetings & events', body: 'The Lagoon Ballroom seats 300 for dinner. The Palm Room and the Boardroom suit training days and private meetings.', image: '/images/serena/boardroom.jpg' },
  { id: 'transport', title: 'Airport transfers & chauffeurs', body: 'Meet-and-greet at Murtala Muhammed International, and chauffeured cars by the hour or day.', image: '/images/serena/exterior.jpg' },
]

/** The hotel's core facilities, shown on the homepage and the services page. */
export const FACILITIES = [
  { icon: 'pickup', title: 'Pick-up & drop-off', body: 'Hassle-free airport and city transfers. Tell us when you land and we’ll take care of the journey.' },
  { icon: 'parking', title: 'Ample parking', body: 'Plenty of secure parking on site, so arriving by car is easy for you and your guests.' },
  { icon: 'roomService', title: 'Room service', body: 'Prompt, reliable room service, with meals and essentials brought right to your door.' },
  { icon: 'laundry', title: 'Laundry service', body: 'Clothes washed, pressed and returned quickly, so you can focus on enjoying your stay.' },
  { icon: 'wifi', title: 'Fast internet', body: 'Fast, reliable Wi-Fi throughout the hotel, for work calls, streaming and staying in touch.' },
  { icon: 'breakfast', title: 'Breakfast', body: 'Start the day well with a fresh breakfast and plenty of choice to suit every taste.' },
] as const

export const SMALL_SERVICES = [
  { title: '24-hour concierge', body: 'Restaurant tables, tickets, tours and anything else Lagos has to offer.' },
  { title: 'Executive lounge', body: 'Breakfast, all-day refreshments and evening drinks for Executive guests.' },
  { title: 'Business centre', body: 'Printing, private workspaces and a quiet place to work.' },
  { title: 'Tours & experiences', body: 'Lekki Conservation Centre, Nike Art Gallery, Tarkwa Bay and Lagos food walks.' },
  { title: 'Backup power', body: 'Uninterrupted power across the hotel, day and night.' },
  { title: 'Babysitting', body: 'Vetted childminders on request, with 24 hours’ notice.' },
  { title: 'Currency & payments', body: 'Pay in naira by card, transfer or cash. International cards accepted.' },
]

export const ABOUT = {
  story: [
    'Serena Hotel and Suites opened in Okota, Lagos, with a simple idea: that a great hotel is measured by how it makes people feel, not by how much marble it has.',
    'We built 150 rooms and suites around light, quiet and space, and we hired people who love looking after others. Many of our team have been with us since the first day.',
    'Today we welcome business travellers, families, wedding parties and returning friends from across Nigeria and the world. Our promise to each of them is the same: warm Nigerian hospitality, done properly.',
  ],
  values: [
    { title: 'Warmth first', body: 'We greet you by name, remember what you like, and treat every request as our own.' },
    { title: 'Quiet comfort', body: 'Calm rooms, considered design and service that is there when you need it and invisible when you don’t.' },
    { title: 'Proudly Lagos', body: 'Local art on our walls, local produce in our kitchen, and local knowledge at the concierge desk.' },
    { title: 'Doing it right', body: 'Fair employment, careful energy use and partnerships with suppliers from across Nigeria.' },
  ],
  milestones: [
    { year: '2019', text: 'Ground broken on Asoge Street, Cele Okota.' },
    { year: '2021', text: 'Doors open with 120 rooms, The Terrace and the Lagoon Bar.' },
    { year: '2023', text: 'Executive floor, Serena Spa and the Lagoon Ballroom added.' },
    { year: '2026', text: '150 rooms and suites, and a new direct-booking experience online.' },
  ],
}

export const FAQ = [
  { q: 'What time are check-in and check-out?', a: 'Check-in is from 14:00 and check-out is by 12:00. Early check-in and late check-out can be arranged, subject to availability.' },
  { q: 'Is breakfast included?', a: 'Choose the Bed & breakfast rate when you book and the buffet at The Terrace is included for two guests.' },
  { q: 'Do you offer airport transfers?', a: 'Yes. Add an airport pickup when you book, or tell us your flight number and we will meet you at arrivals.' },
  { q: 'Can I cancel my booking?', a: 'Most rates can be cancelled free of charge until 48 hours before arrival. You can cancel or change your dates online under “Manage booking”.' },
  { q: 'Is there parking?', a: 'Yes, secure valet parking is free for staying guests.' },
  { q: 'Do you host weddings and conferences?', a: 'Yes. The Lagoon Ballroom, the Palm Room and the Boardroom host everything from 10-person meetings to 450-guest celebrations. Contact our events team for a quote.' },
]
