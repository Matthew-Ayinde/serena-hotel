/* Staff help content: what each role does, how every screen works, and the words the hotel uses.
   Plain data, so the help centre, the in-page help panel and the search palette share one source.
   In steps and tips, **Label** marks a button, tab or field exactly as it appears on screen. */

import type { Role } from './types'
import type { Screen } from './permissions'

export type GuideKey = Screen | 'account' | 'basics'

export interface HelpTask {
  id: string
  title: string
  /** When you would do this, in a few words. */
  when?: string
  steps: string[]
  tip?: string
  /** Only some roles can finish this task (e.g. refunds). */
  roles?: Role[]
}

export interface ScreenGuide {
  key: GuideKey
  title: string
  href: string
  summary: string
  /** What you see when you open the screen, top to bottom. */
  layout: { name: string; body: string }[]
  tasks: HelpTask[]
  tips: string[]
  related: GuideKey[]
}

export interface RoutineItem {
  id: string
  text: string
  href?: string
}

export interface RoleGuide {
  role: Role
  title: string
  mission: string
  responsibilities: string[]
  routine: { phase: 'Start of shift' | 'During the shift' | 'End of shift'; items: RoutineItem[] }[]
  /** Screens in the order this role uses them most. */
  focus: GuideKey[]
  watchOut: string[]
}

/* ── Roles ────────────────────────────────────────────────────────────────── */

export const ROLE_GUIDES: Record<Role, RoleGuide> = {
  manager: {
    role: 'manager',
    title: 'General manager',
    mission: 'You run the whole hotel from here. You see every screen, approve sensitive money actions, set prices and policies, decide who can see what, and read the numbers every morning.',
    responsibilities: [
      'Review yesterday’s results and today’s house every morning',
      'Approve voids, discounts and refunds with your personal PIN',
      'Set room prices, seasons, rate plans and promo codes',
      'Manage staff accounts, roles and screen access',
      'Prepare and approve payroll, approve leave',
      'Make sure the night audit closes every day',
      'Watch the audit log for unusual activity',
    ],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 'm-dash', text: 'Read the Dashboard: occupancy, arrivals, departures and Needs attention', href: '/staff/dashboard' },
          { id: 'm-audit', text: 'Confirm last night’s audit closed (top bar shows Night audit closed)', href: '/staff/dashboard' },
          { id: 'm-reports', text: 'Check yesterday’s revenue, ADR and RevPAR in Reports', href: '/staff/reports' },
          { id: 'm-handover', text: 'Read the overnight shift handover', href: '/staff/front-desk?tab=handover' },
        ],
      },
      {
        phase: 'During the shift',
        items: [
          { id: 'm-requests', text: 'Follow up open guest requests and complaints', href: '/staff/front-desk?tab=requests' },
          { id: 'm-ooo', text: 'Check rooms out of order and urgent maintenance', href: '/staff/maintenance' },
          { id: 'm-rates', text: 'Look at the 30-night forecast and adjust rates if needed', href: '/staff/rates' },
          { id: 'm-po', text: 'Review purchase orders and stock below par', href: '/staff/inventory' },
          { id: 'm-leave', text: 'Approve pending leave requests', href: '/staff/hr' },
        ],
      },
      {
        phase: 'End of shift',
        items: [
          { id: 'm-log', text: 'Skim the audit log for voids, refunds and discounts', href: '/staff/audit' },
          { id: 'm-cash', text: 'Check cashier shifts balanced in Accounting', href: '/staff/accounting' },
        ],
      },
    ],
    focus: ['dashboard', 'reports', 'rates', 'front-desk', 'settings', 'hr', 'accounting', 'audit'],
    watchOut: [
      'Set your approval PIN in My account first. Without it, staff can’t get voids, discounts or refunds approved.',
      'Price changes apply immediately to the website and to new bookings. Existing bookings keep their agreed rate.',
      'Unticking a screen in Roles & permissions hides it from that role straight away.',
    ],
  },
  frontdesk: {
    role: 'frontdesk',
    title: 'Front office',
    mission: 'You are the guest’s first and last impression. You take bookings, check guests in and out, keep their bills right, and make sure every request reaches the right team.',
    responsibilities: [
      'Create reservations and walk-ins',
      'Check guests in: ID, room, deposit and signature',
      'Post charges and take payments on guest folios',
      'Check guests out with a settled bill',
      'Log guest requests and complaints and follow them up',
      'Hand over to the next shift with notes and cash in drawer',
      'Run the night audit when the night shift closes the day',
    ],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 'f-handover', text: 'Read the last shift handover', href: '/staff/front-desk?tab=handover' },
          { id: 'f-arrivals', text: 'Go through today’s arrivals: VIPs, balances due, unassigned rooms', href: '/staff/front-desk' },
          { id: 'f-rooms', text: 'Check which rooms are ready on Room status', href: '/staff/front-desk?tab=rooms' },
        ],
      },
      {
        phase: 'During the shift',
        items: [
          { id: 'f-checkin', text: 'Check in arrivals as they come', href: '/staff/front-desk' },
          { id: 'f-checkout', text: 'Settle folios and check out departures', href: '/staff/front-desk?tab=departures' },
          { id: 'f-requests', text: 'Log and resolve guest requests', href: '/staff/front-desk?tab=requests' },
          { id: 'f-res', text: 'Take new bookings and keep the calendar tidy (no Unassigned arrivals)', href: '/staff/reservations' },
        ],
      },
      {
        phase: 'End of shift',
        items: [
          { id: 'f-drawer', text: 'Count the cash drawer', href: '/staff/front-desk?tab=handover' },
          { id: 'f-save', text: 'Save the shift handover with notes for the next shift', href: '/staff/front-desk?tab=handover' },
          { id: 'f-audit', text: 'Night shift: run the night audit once arrivals are done', href: '/staff/dashboard' },
        ],
      },
    ],
    focus: ['front-desk', 'reservations', 'folio', 'guests', 'housekeeping', 'services', 'events', 'dashboard'],
    watchOut: [
      'Check-out is blocked until the folio balance is zero. Take payment or move the balance to the company’s city ledger.',
      'Voids, discounts and refunds may need a manager’s PIN. Ask the manager to type it in themselves.',
      'Blacklisted guests show a warning. Only a manager can accept their bookings.',
    ],
  },
  housekeeping: {
    role: 'housekeeping',
    title: 'Housekeeping',
    mission: 'You turn rooms around so they can be sold. Every room you finish and inspect goes on sale straight away at the front desk and on the website.',
    responsibilities: [
      'Clean the rooms assigned to you, starting with arrivals and VIPs',
      'Inspect rooms with the checklist (supervisors)',
      'Post minibar consumption to the guest’s bill',
      'Report faults, and block rooms that can’t be sold',
      'Log lost and found items',
    ],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 'h-mine', text: 'Open My tasks and see your rooms for today', href: '/staff/housekeeping' },
          { id: 'h-arr', text: 'Do rooms with an Arrival or VIP badge first', href: '/staff/housekeeping' },
        ],
      },
      {
        phase: 'During the shift',
        items: [
          { id: 'h-start', text: 'Tap Start cleaning when you enter a room, Mark clean when you leave', href: '/staff/housekeeping' },
          { id: 'h-minibar', text: 'Post minibar items for occupied rooms', href: '/staff/housekeeping' },
          { id: 'h-fault', text: 'Report any fault you see', href: '/staff/housekeeping' },
        ],
      },
      {
        phase: 'End of shift',
        items: [
          { id: 'h-lf', text: 'Log anything found in rooms in Lost & found', href: '/staff/housekeeping?view=lost' },
          { id: 'h-done', text: 'Check Completed today matches the rooms you did', href: '/staff/housekeeping' },
        ],
      },
    ],
    focus: ['housekeeping', 'maintenance', 'account'],
    watchOut: [
      'Works offline: if the signal drops, your taps are saved and sent when you’re back online.',
      'Blocking a room (out of order) takes it off sale. Only do it if a guest really can’t use it.',
    ],
  },
  restaurant: {
    role: 'restaurant',
    title: 'Restaurant & bar',
    mission: 'You serve diners and drinkers in the restaurant, pool bar and room service, send orders to the kitchen and bar, and settle bills or charge them to the guest’s room.',
    responsibilities: [
      'Open checks and ring up orders',
      'Send orders to the kitchen or bar',
      'Settle bills (cash, card, transfer, split) or post them to a room',
      'Reprint receipts when asked (every reprint is logged)',
      'Tell the storekeeper when items run short',
    ],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 'r-open', text: 'Check Open checks left from the last shift', href: '/staff/pos' },
          { id: 'r-menu', text: 'Know which items are off the till today', href: '/staff/inventory' },
        ],
      },
      {
        phase: 'During the shift',
        items: [
          { id: 'r-ring', text: 'Ring up orders and tap Send order', href: '/staff/pos' },
          { id: 'r-settle', text: 'Settle or Post to room when the guest is done', href: '/staff/pos' },
        ],
      },
      {
        phase: 'End of shift',
        items: [
          { id: 'r-close', text: 'Make sure no checks are left open', href: '/staff/pos' },
          { id: 'r-cash', text: 'Count your cash against Recent checks', href: '/staff/pos' },
        ],
      },
    ],
    focus: ['pos', 'inventory', 'account'],
    watchOut: [
      'Post to room works only for guests in house, and you must type the guest’s surname. That stops bills going to the wrong room.',
      'Voiding a check may need a manager’s PIN.',
      'The till works offline. Orders sync when the connection returns.',
    ],
  },
  storekeeper: {
    role: 'storekeeper',
    title: 'Stores',
    mission: 'You keep the hotel stocked without waste: receive deliveries, issue stock to departments, count what’s on the shelves, and order before anything runs out.',
    responsibilities: [
      'Receive deliveries against purchase orders',
      'Issue stock to departments and transfer between stores',
      'Record wastage and spoilage',
      'Do stock counts and explain variances',
      'Raise purchase orders for items below par',
    ],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 's-par', text: 'Check Items below par on Stock levels', href: '/staff/inventory' },
          { id: 's-po', text: 'See which purchase orders are due in', href: '/staff/inventory' },
        ],
      },
      {
        phase: 'During the shift',
        items: [
          { id: 's-recv', text: 'Receive deliveries against their purchase orders', href: '/staff/inventory' },
          { id: 's-issue', text: 'Record every issue, transfer and wastage', href: '/staff/inventory' },
        ],
      },
      {
        phase: 'End of shift',
        items: [
          { id: 's-reorder', text: 'Use Reorder now to draft orders for low items', href: '/staff/inventory' },
          { id: 's-moves', text: 'Check today’s Movements are complete', href: '/staff/inventory' },
        ],
      },
    ],
    focus: ['inventory', 'account'],
    watchOut: ['Restaurant sales take ingredients off stock by recipe. If counts drift, check the recipes are right.', 'A stock count sets the quantity on hand, and the difference is logged as a variance.'],
  },
  accountant: {
    role: 'accountant',
    title: 'Accounts',
    mission: 'You make sure every naira is accounted for: reconcile payments with the bank and cash drawers, chase company accounts, record expenses, and export the books.',
    responsibilities: [
      'Reconcile payments by method against bank statements and cash',
      'Chase city ledger balances owed by companies',
      'Record expenses',
      'Check cashier shifts for variances',
      'Export journals and reports for the accounting package',
    ],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 'a-pnl', text: 'Review yesterday in Profit & loss', href: '/staff/accounting' },
          { id: 'a-shifts', text: 'Check cashier shifts for variances', href: '/staff/accounting' },
        ],
      },
      {
        phase: 'During the shift',
        items: [
          { id: 'a-recon', text: 'Reconcile Payments by method with the bank', href: '/staff/accounting' },
          { id: 'a-ledger', text: 'Record company payments on the city ledger', href: '/staff/accounting' },
          { id: 'a-exp', text: 'Record supplier invoices as expenses', href: '/staff/accounting' },
        ],
      },
      {
        phase: 'End of shift',
        items: [{ id: 'a-csv', text: 'Export the CSV for your accounting package', href: '/staff/accounting' }],
      },
    ],
    focus: ['accounting', 'reports', 'folio', 'dashboard'],
    watchOut: ['Revenue figures are net of VAT and service charge. Both are shown separately.', 'A day’s figures are locked once its night audit has run.'],
  },
  maintenance: {
    role: 'maintenance',
    title: 'Maintenance',
    mission: 'You keep the building working. You fix what’s reported, get blocked rooms back on sale fast, and carry out preventive jobs before things break.',
    responsibilities: ['Work through open tickets, urgent first', 'Resolve tickets with a note of what was done', 'Return out-of-order rooms to service', 'Do preventive maintenance jobs when they’re due'],
    routine: [
      {
        phase: 'Start of shift',
        items: [
          { id: 'x-urgent', text: 'Open Maintenance and start with Urgent and Room blocked tickets', href: '/staff/maintenance' },
          { id: 'x-pm', text: 'Check Preventive jobs due', href: '/staff/maintenance' },
        ],
      },
      {
        phase: 'During the shift',
        items: [{ id: 'x-resolve', text: 'Resolve each ticket with what you did', href: '/staff/maintenance' }],
      },
      {
        phase: 'End of shift',
        items: [{ id: 'x-ooo', text: 'Make sure fixed rooms are back on sale', href: '/staff/maintenance' }],
      },
    ],
    focus: ['maintenance', 'housekeeping', 'account'],
    watchOut: ['A blocked room earns nothing. Every hour it stays out of order is lost revenue.', 'Write what you actually did in the resolution. The next technician reads it.'],
  },
}

/* ── Screens ──────────────────────────────────────────────────────────────── */

export const SCREEN_GUIDES: ScreenGuide[] = [
  {
    key: 'basics',
    title: 'Getting around',
    href: '/staff/help',
    summary: 'How the console is laid out, how to find anything quickly, and what the signs in the top bar mean.',
    layout: [
      { name: 'Sidebar', body: 'Every screen your role can open, grouped into Operations, Business and Administration. Numbers next to a screen are things waiting for you.' },
      { name: 'Search (⌘K / Ctrl K)', body: 'Jump to any screen, guest, booking code or room number. Type 2 or more digits to find a room.' },
      { name: 'Top bar', body: 'Where you are, whether you are Live or Offline, the business date and time, and whether tonight’s night audit is open or closed.' },
      { name: 'Help (?)', body: 'Opens help for the screen you are on. Press ? on your keyboard anywhere.' },
      { name: 'Your name', body: 'Bottom of the sidebar. Opens My account (password, PIN, roster, leave). The moon/sun switches light and dark mode.' },
    ],
    tasks: [
      {
        id: 'find',
        title: 'Find a guest, booking or room fast',
        steps: ['Press **⌘K** (Mac) or **Ctrl K** (Windows), or click **Search or jump to…**', 'Type a guest name, a booking code, a room number or a screen name', 'Use **↑ ↓** to choose and **Enter** to open'],
        tip: 'In-house guests open on their folio. Confirmed bookings open in the reservations calendar.',
      },
      {
        id: 'offline',
        title: 'Keep working when the internet drops',
        steps: ['The top bar shows **Offline** and how many actions are waiting', 'Housekeeping and till actions keep working and are queued', 'When the connection returns, they are sent automatically and the badge disappears'],
        tip: 'Don’t sign out while actions are waiting, or they may be lost.',
      },
    ],
    tips: ['The console signs you out after a period of no activity on shared machines. Sign out yourself when you leave a desk.', 'Every change is recorded in the audit log with your name.'],
    related: ['account', 'dashboard'],
  },
  {
    key: 'dashboard',
    title: 'Dashboard',
    href: '/staff/dashboard',
    summary: 'The morning briefing: how full the hotel is tonight, who is arriving and leaving, revenue, what needs attention, and the button that closes the day.',
    layout: [
      { name: 'The house tonight', body: 'Occupancy ring, change versus yesterday, and the Run night audit button.' },
      { name: 'Today’s movements', body: 'Arrivals, departures and in-house counts, each linking to the front desk.' },
      { name: 'KPIs', body: 'ADR tonight, RevPAR, Posted today and Revenue · 30 days.' },
      { name: 'Needs attention', body: 'Unpaid arrivals, dirty rooms with arrivals, urgent faults, open complaints. Each item links to where you fix it.' },
      { name: 'Guest sentiment & Recent activity', body: 'Latest survey scores and the last few audit-log entries.' },
    ],
    tasks: [
      {
        id: 'night-audit',
        title: 'Run the night audit (close the day)',
        when: 'Once a day, after the last arrival. Runs automatically at 03:00 if nobody does it.',
        roles: ['manager', 'frontdesk'],
        steps: [
          'Check in or cancel any remaining arrivals on the front desk',
          'On the Dashboard, click **Run night audit**',
          'Read what it will do: post tonight’s room charges, release no-shows, lock the day’s figures and email the daily report',
          'Click **Run audit**',
          'The top bar changes to **Night audit closed** and the business date moves to the next day',
        ],
        tip: 'Pending arrivals become no-shows. Check them first.',
      },
      {
        id: 'attention',
        title: 'Clear the Needs attention list',
        steps: ['Read each item in **Needs attention**', 'Click the item to jump to the screen where it is fixed', 'It disappears from the list once the problem is solved'],
      },
    ],
    tips: ['ADR = room revenue ÷ rooms sold. RevPAR = room revenue ÷ rooms available. RevPAR rises when you fill rooms or raise prices.'],
    related: ['front-desk', 'reports'],
  },
  {
    key: 'front-desk',
    title: 'Front desk',
    href: '/staff/front-desk',
    summary: 'The front office workspace for the day: arrivals to check in, departures to check out, guests in house, room readiness, guest requests and the shift handover.',
    layout: [
      { name: 'Arrivals', body: 'Today’s expected guests with room, balance due on arrival and a Check in button.' },
      { name: 'Departures', body: 'Guests leaving today, with balance and a Folio button to settle and check out.' },
      { name: 'In house', body: 'Everyone staying tonight. Click a guest to open their folio.' },
      { name: 'Room status', body: 'Every room by floor: clean, dirty, inspected, occupied or out of order.' },
      { name: 'Requests', body: 'Guest requests and complaints, routed to the right team and tracked until resolved.' },
      { name: 'Shift handover', body: 'Notes and cash in drawer from each shift to the next.' },
    ],
    tasks: [
      {
        id: 'check-in',
        title: 'Check in a guest',
        when: 'When the guest arrives at the desk',
        steps: [
          'On **Arrivals**, find the guest (search by guest, booking or room) and click **Check in**',
          '**Guest & ID**: confirm phone and email, choose the **ID document**, type the **ID number** and upload a photo of the ID',
          '**Room**: pick a clean or inspected room. Tick **Show upgrades** to offer a better room type',
          '**Payment & signature**: enter **Collect now (₦)**, choose the **Method**, add the **Reference** for card or transfer',
          'Set the number of **Key cards**, tick that the guest accepts hotel policies, and have the guest sign',
          'Finish. The room shows as occupied and housekeeping and the calendar update',
        ],
        tip: 'A guest who has not been assigned a room can still be checked in: you pick the room in step 2.',
      },
      {
        id: 'walk-in',
        title: 'Take a walk-in guest',
        steps: ['Click **Walk-in** at the top of the front desk', 'Choose **Returning guest** to search the guest, or **New guest** to type their details', 'Pick the room type, room and dates. The price is calculated live', 'Save, then continue straight to check-in'],
      },
      {
        id: 'check-out',
        title: 'Check out a guest',
        when: 'On the departure day',
        steps: [
          'On **Departures**, click **Folio** next to the guest',
          'Check every charge with the guest. Add anything missing with **Add charge**',
          'Click **Take payment** and settle the balance. You can split it across methods, or bill a company with **City ledger**',
          'When the balance reads **Paid in full**, click **Check out**',
          'Choose whether to add loyalty points and send the feedback survey, then **Confirm check-out**',
          'The room becomes dirty and a cleaning task is created automatically',
        ],
        tip: 'Check-out is blocked while there is a balance. This protects the hotel from unpaid bills.',
      },
      {
        id: 'request',
        title: 'Log a guest request or complaint',
        steps: ['Open **Requests** and click **Log request**', 'Choose the guest (or **Not in house / walk-up**), **Type** (Request or Complaint), **Team** and **Priority**', 'Describe it in **What does the guest need?** and **Save**', 'When it’s done, click **Resolve** and write the **Resolution**'],
        tip: 'Low survey scores open a complaint here automatically.',
      },
      {
        id: 'handover',
        title: 'Hand over your shift',
        when: 'At the end of every shift',
        steps: ['Open **Shift handover**', 'Count the drawer and enter **Cash in drawer (₦)**', 'Write **Notes for the next shift**: late arrivals, VIPs, open complaints, cash issues', 'Click **Save handover**. The next shift sees it at the top of the **Handover log**'],
      },
    ],
    tips: ['The number next to Front desk in the sidebar is arrivals + departures still pending + open requests.', 'VIP guests are marked with a gold star everywhere.'],
    related: ['folio', 'reservations', 'guests', 'housekeeping'],
  },
  {
    key: 'reservations',
    title: 'Reservations calendar',
    href: '/staff/reservations',
    summary: 'A tape chart of every room across the coming days. See occupancy at a glance, drag bookings to move them, create bookings, group blocks and a waitlist.',
    layout: [
      { name: 'Toolbar', body: 'Previous week, Today, Next week, Jump to date and a room type filter.' },
      { name: 'Unassigned lane', body: 'Bookings that don’t have a room yet. Drag them onto a room.' },
      { name: 'Room rows', body: 'One row per room, one column per night. Bars are bookings, coloured by status.' },
      { name: 'Waitlist', body: 'Guests waiting for a sold-out date. It shows when a room has opened up.' },
    ],
    tasks: [
      {
        id: 'new',
        title: 'Create a reservation',
        steps: [
          'Click **New reservation**, or click an empty cell on the calendar to start with that room and date',
          'Choose **Returning guest** (search by name, phone, email or company) or **New guest**',
          'Set **Check-in**, **Check-out**, **Adults**, **Children**, **Room type**, **Room** and **Rate plan**',
          'Set the **Source**. Enter an **Agreed rate** only if a different price was negotiated',
          'If the guest paid a deposit, enter **Deposit received**, **Method** and **Reference**',
          'Save. The guest gets a confirmation email',
        ],
        tip: 'The system won’t let two bookings share a room on the same night, even when two people book at the same moment.',
      },
      {
        id: 'move',
        title: 'Move a booking to another room or date',
        steps: ['Drag the booking bar to another room row or to other dates', 'Release it. The price and availability are checked before the move is saved', 'If the move is not possible, the booking snaps back and you are told why'],
      },
      {
        id: 'amend',
        title: 'Amend or cancel a booking',
        steps: ['Click the booking bar to open its drawer', 'Use **Amend** to change guests, rate or notes', 'Use **Cancel** to cancel. The policy and the amount paid (which is not refunded) are shown before you confirm. Before check-in time, offer the guest a date change with **Amend** first', 'Use **Send a payment link** to email the guest a secure Paystack link. The payment posts to the folio automatically'],
      },
      {
        id: 'group',
        title: 'Block rooms for a group',
        steps: ['Click **Group block**', 'Enter the **Group name**, contact, dates, **Room type**, number of **Rooms** and **Group rate (₦)**', 'Optionally link a **Company account** and set a **Rooming list cut-off**', 'Click **Block rooms**'],
      },
      {
        id: 'waitlist',
        title: 'Put a guest on the waitlist',
        steps: ['Open **Waitlist** and click **Add to the waitlist**', 'Enter the guest, dates and room type', 'When a room opens up, the entry shows it. Click **Book** to turn it into a reservation'],
      },
    ],
    tips: ['Keep the Unassigned lane empty for today’s arrivals so check-in is quick.', 'Out-of-order rooms are greyed out and can’t take bookings.'],
    related: ['front-desk', 'rates', 'guests'],
  },
  {
    key: 'folio',
    title: 'Guest bills (folios)',
    href: '/staff/front-desk?tab=inhouse',
    summary: 'The guest’s running bill: every charge and payment for their stay, with taxes, discounts, voids, refunds, invoices and check-out.',
    layout: [
      { name: 'Summary', body: 'Charges (net), service charge, VAT, levy, payments, and the balance.' },
      { name: 'Ledger', body: 'Every charge and payment with date, department, who posted it and the amount.' },
      { name: 'Actions', body: 'Add charge, Take payment, Discount, Refund, Use points, Payment link, Email or Print the invoice, Check out.' },
    ],
    tasks: [
      {
        id: 'charge',
        title: 'Post a charge',
        steps: ['Click **Add charge**', 'Choose the **Department**, type a **Description** and the **Amount (₦, net)**', 'Click **Post charge**. Service charge and VAT are added on the folio'],
        tip: 'Restaurant, minibar and spa charges arrive on the folio by themselves when other teams post them to the room.',
      },
      {
        id: 'pay',
        title: 'Take a payment (including split payments)',
        steps: ['Click **Take payment**', 'Enter the **Amount (₦)**, **Method** and **Reference** (POS approval code or transfer reference)', 'Add another row to split across methods, e.g. part cash, part card', 'Choose **City ledger** to bill the guest’s company instead', 'Click **Take payment**'],
      },
      {
        id: 'void',
        title: 'Void a wrong charge',
        steps: ['Find the charge in the ledger and choose **Void charge**', 'Write the **Reason**', 'If asked, a manager types their **Manager PIN**', 'Confirm. The line stays visible, crossed out, and the void is logged'],
        tip: 'Managers don’t need a second approval.',
      },
      {
        id: 'discount',
        title: 'Apply a discount',
        steps: ['Click **Discount**', 'Enter the amount and a reason (e.g. noise complaint, goodwill)', 'A manager PIN may be needed', 'Click **Apply discount**. It posts as a negative line, net of tax'],
      },
      {
        id: 'refund',
        title: 'Issue a refund',
        roles: ['manager'],
        steps: ['Click **Refund** (shown to managers when the guest has paid)', 'Enter the amount, method and reason (e.g. early departure, overpayment)', 'Confirm. It’s recorded in Accounting and the audit log'],
      },
      {
        id: 'move-room',
        title: 'Move a guest to another room',
        steps: ['On the folio, choose **Move to another room**', 'Pick the new room from **Choose a room**', 'Confirm. The old room becomes dirty for housekeeping'],
      },
      {
        id: 'invoice',
        title: 'Send or print the invoice',
        steps: ['Click **Email the invoice** to send it to the guest, or **Print or save PDF**', 'Before check-out it’s a running bill. At check-out a final invoice with a number is issued'],
      },
    ],
    tips: ['Charges are shown net. Service charge and VAT are calculated on the total.', 'Use Move charge to put a charge on another guest’s folio, e.g. a friend paying for dinner.'],
    related: ['front-desk', 'accounting', 'pos'],
  },
  {
    key: 'guests',
    title: 'Guests & companies',
    href: '/staff/guests',
    summary: 'One profile per person, shared by every desk: stay history, spend, preferences, VIP and blacklist, privacy requests, company accounts and post-stay feedback.',
    layout: [
      { name: 'Profiles', body: 'All guests, filterable by In house, VIP, Corporate, Blacklisted and Possible duplicates.' },
      { name: 'Companies & agents', body: 'Corporate and agent accounts with negotiated discount, credit limit and commission.' },
      { name: 'Feedback', body: 'Post-stay survey scores. Scores of 3 or less open a complaint.' },
    ],
    tasks: [
      {
        id: 'profile',
        title: 'Update a guest’s preferences or details',
        steps: ['Search the guest and open their profile', 'Use **Edit guest details** for contact details', 'Under **Preferences**, add things like “Feather-free pillows”. Front desk and housekeeping see these', 'Use **Internal notes** for staff-only remarks'],
      },
      {
        id: 'merge',
        title: 'Merge duplicate profiles',
        steps: ['Open the **Possible duplicates** filter, or the warning on a profile', 'Click **Review and merge**', 'Choose the profile to keep. Bookings, stays and preferences from the other are moved onto it'],
      },
      {
        id: 'vip',
        title: 'Mark a VIP or blacklist a guest',
        steps: ['On the profile, switch **VIP** on to flag them everywhere', 'To blacklist, click **Blacklist** and write a clear reason (e.g. damaged furniture, unpaid bill)', 'Front desk is warned, and only a manager can accept their future bookings'],
      },
      {
        id: 'company',
        title: 'Set up a company account',
        steps: ['Open **Companies & agents** and click **New account**', 'Enter the name, contact, **Discount on room rate (%)**, **Credit limit (₦)** and for agents **Commission (%)**', 'Save. Guests from this company can now settle to the city ledger'],
      },
      {
        id: 'ndpa',
        title: 'Handle a privacy (NDPA) request',
        roles: ['manager'],
        steps: ['Open the guest’s profile and scroll to **Privacy and consent**', 'Click **Export guest data** to download everything held about them for a subject access request', 'Or choose **Erase personal data**, type the confirmation and click **Erase permanently**. Financial records stay, personal details go', 'Guests with a current or upcoming stay can only be erased after they check out'],
      },
    ],
    tips: ['Always search before creating a new guest. It keeps history in one place.'],
    related: ['front-desk', 'reservations', 'accounting'],
  },
  {
    key: 'housekeeping',
    title: 'Housekeeping',
    href: '/staff/housekeeping',
    summary: 'A mobile-friendly task board: rooms to clean, inspections, minibar, faults and lost & found. Every room you finish is back on sale straight away.',
    layout: [
      { name: 'My tasks / All tasks', body: 'Room cards with type, floor, who it’s assigned to and badges for Arrival, VIP in room, Occupied or Vacant.' },
      { name: 'Rooms', body: 'Every room’s cleaning status, with Mark dirty, Send to maintenance and Return to service.' },
      { name: 'Lost & found', body: 'Items found, held for 90 days, marked returned when collected.' },
    ],
    tasks: [
      {
        id: 'clean',
        title: 'Clean a room',
        steps: ['Open **My tasks**', 'Tap **Start cleaning** when you enter the room. The card turns gold and a timer starts', 'When finished, tap **Mark clean**', 'The room is clean and the front desk can sell it. If a guest is arriving, the front desk is told they can check in'],
        tip: 'Do Arrival and VIP rooms first. The front desk is waiting for them.',
      },
      {
        id: 'inspect',
        title: 'Inspect a room (supervisor)',
        steps: ['Tap **Inspect room** on an Inspection task', 'Tick every checklist item. Add photos of anything the next attendant should see', 'Tap **Pass inspection**. The room is ready to sell and the front desk updates'],
      },
      {
        id: 'assign',
        title: 'Assign a task to an attendant',
        roles: ['manager', 'frontdesk', 'housekeeping'],
        steps: ['Open **All tasks** and click **Assign task**', 'Choose the **Room**, **Task** type, **Attendant** and add a **Note**', 'Click **Assign**'],
      },
      {
        id: 'minibar',
        title: 'Post minibar items',
        steps: ['On an occupied room’s card, tap the glass icon (**Post minibar**)', 'Enter the items used', 'Tap **Post to room**. It’s on the guest’s folio straight away'],
      },
      {
        id: 'fault',
        title: 'Report a fault',
        steps: ['Tap the spanner icon (**Report a fault**) on the room card', 'Describe the fault. Tick **Urgent** if it affects the guest now', 'Tick **Block room from sale (out of order)** only if the room can’t be used', 'Tap **Report fault**. Maintenance gets a ticket'],
      },
      {
        id: 'lost',
        title: 'Log a lost & found item',
        steps: ['Open **Lost & found** and click **Log item**', 'Describe the **Item** and **Where** it was found', 'When the owner collects it, click **Mark returned**'],
      },
    ],
    tips: ['New tasks appear automatically when guests check out and after the night audit (stay-over cleans).', 'Works offline. Taps are queued and sent when you reconnect.'],
    related: ['maintenance', 'front-desk'],
  },
  {
    key: 'maintenance',
    title: 'Maintenance',
    href: '/staff/maintenance',
    summary: 'Fault tickets from every department, rooms out of order, and the preventive schedule that keeps the building running.',
    layout: [
      { name: 'Stats', body: 'Open tickets, Urgent, Rooms out of order and Preventive jobs due.' },
      { name: 'Open / Resolved', body: 'Tickets with area, issue, who it’s assigned to, and badges for Urgent and Room blocked.' },
      { name: 'Preventive schedule', body: 'Recurring jobs (AC servicing, generator, pool) and when they are next due.' },
    ],
    tasks: [
      {
        id: 'new',
        title: 'Raise a ticket',
        steps: ['Click **New ticket**', 'Choose the **Room**, or type a public **Area** (lobby, pool deck, kitchen)', 'Describe the **Issue**, tick **Urgent** if needed', 'Tick **Block room from sale (out of order)** if guests can’t use it', 'Choose who to **Assign** it to and save'],
      },
      {
        id: 'resolve',
        title: 'Resolve a ticket and return the room',
        steps: ['Click **Resolve** on the ticket', 'Write **What was done** (e.g. replaced AC capacitor, tested for 30 minutes)', 'Confirm. A blocked room goes back to housekeeping to be cleaned and sold'],
      },
      {
        id: 'pm',
        title: 'Complete a preventive job',
        steps: ['Open **Preventive schedule**', 'Find the job that is due and click **Mark done**', 'Its next due date moves forward automatically'],
      },
    ],
    tips: ['Preventive reminders are checked every morning at 07:00.'],
    related: ['housekeeping'],
  },
  {
    key: 'pos',
    title: 'Restaurant & bar till',
    href: '/staff/pos',
    summary: 'Ring up orders in the restaurant, pool bar or room service, send them to the kitchen or bar, and settle them or charge them to a guest’s room.',
    layout: [
      { name: 'Outlet', body: 'Restaurant, Pool bar or Room service. Happy hour discounts apply automatically to bar items.' },
      { name: 'Menu', body: 'Items by category. Find item searches the menu.' },
      { name: 'Check', body: 'The current order with quantities, subtotal, service charge and VAT, and the action buttons.' },
      { name: 'Open checks / Recent checks', body: 'Pick up a check from any till, or reprint a closed one.' },
    ],
    tasks: [
      {
        id: 'order',
        title: 'Take an order',
        steps: ['Choose the outlet and enter the **Table number**', 'Tap menu items to add them. Use **More** / **Less** to change quantities', 'Tap **Send order** to send it to the kitchen or bar'],
      },
      {
        id: 'settle',
        title: 'Settle a bill',
        steps: ['Open the check and tap **Settle now**', 'Choose the method. Use **Split the bill** to split across methods or people', 'Confirm, then **Print** the receipt (58 mm or 80 mm)'],
      },
      {
        id: 'room',
        title: 'Charge a bill to a guest’s room',
        steps: ['Tap **Post to room**', 'Search the room number or guest name. Only in-house guests appear', 'Type the **Guest surname** to confirm', 'Confirm. It appears on the guest’s folio instantly'],
      },
      {
        id: 'void',
        title: 'Void a check',
        steps: ['Open the check and tap **Void check**', 'Enter the **Reason**', 'A manager types the **Manager PIN** if required', 'Confirm'],
      },
      {
        id: 'reprint',
        title: 'Reprint a receipt',
        steps: ['Find the check in **Recent checks**', 'Tap **Reprint receipt**. Every reprint is logged'],
      },
    ],
    tips: ['Selling an item takes its recipe ingredients off stock automatically.', 'The till keeps working offline.'],
    related: ['inventory', 'folio'],
  },
  {
    key: 'services',
    title: 'Spa, tours & services',
    href: '/staff/services',
    summary: 'Spa treatments, gym sessions, tours, transport and laundry, booked for guests and charged to their room.',
    layout: [
      { name: 'Bookings', body: 'Upcoming service bookings with guest, time and status.' },
      { name: 'Services & prices', body: 'The catalogue: name, category, duration, price and whether it’s on sale.' },
    ],
    tasks: [
      {
        id: 'book',
        title: 'Book a service for a guest',
        steps: ['On **Services & prices**, click the service, or use **Book a service**', 'Choose the **In-house guest**, or type a **Guest name** for someone not staying', 'Set the **Date** and **Time** and confirm', 'The charge posts to an in-house guest’s folio'],
      },
      {
        id: 'add',
        title: 'Add or change a service',
        roles: ['manager'],
        steps: ['Click **Add service** or edit an existing one', 'Set **Name**, **Category**, **Duration (minutes)**, **Price (₦, net)** and **Description**', 'Switch **On sale** off to hide it without deleting it'],
      },
    ],
    tips: [],
    related: ['folio', 'front-desk'],
  },
  {
    key: 'inventory',
    title: 'Inventory & purchasing',
    href: '/staff/inventory',
    summary: 'Stock in every store, reorder alerts, purchase orders, every movement in and out, and the menu with recipes that deduct ingredients when sold.',
    layout: [
      { name: 'Stock levels', body: 'Every item with store, on hand, par level and value. Red means below par.' },
      { name: 'Purchase orders', body: 'Draft, sent and received orders per supplier.' },
      { name: 'Movements', body: 'Received, issued, transferred, wasted, counted and sold.' },
      { name: 'Menu & recipes', body: 'Till prices and the ingredients each item uses.' },
    ],
    tasks: [
      {
        id: 'move',
        title: 'Record a stock movement',
        steps: ['Click the item on **Stock levels**', 'Choose the movement: **Issue to a department**, **Transfer to another store**, **Wastage / spoilage**, **Received (no purchase order)** or **Stock count**', 'Enter the quantity and a **Note** and save'],
      },
      {
        id: 'reorder',
        title: 'Reorder items below par',
        steps: ['Click **Reorder now**', 'The system drafts one order per supplier, topping each item back up to twice its par level', 'Review the **Draft purchase orders** and send them'],
      },
      {
        id: 'receive',
        title: 'Receive a delivery',
        steps: ['Open **Purchase orders** and click the order', 'Click **Receive goods**, and adjust quantities to what actually arrived', 'Confirm. Stock goes up and the movement is recorded'],
      },
      {
        id: 'count',
        title: 'Do a stock count',
        steps: ['Open the item and choose **Stock count**', 'Enter the **Counted quantity**', 'The difference is logged as a variance in Movements'],
      },
      {
        id: 'recipe',
        title: 'Set a menu item’s recipe',
        steps: ['Open **Menu & recipes** and edit the item', 'Under **Recipe (deducted per item sold)**, **Choose ingredient** and the quantity per portion', 'Tick **Available on the till** and save'],
      },
    ],
    tips: ['Set realistic par levels. They drive the reorder alerts.'],
    related: ['pos', 'accounting'],
  },
  {
    key: 'accounting',
    title: 'Accounting',
    href: '/staff/accounting',
    summary: 'Revenue by department, expenses, payments by method, company accounts and cashier shifts, exportable as CSV for your accounting package.',
    layout: [
      { name: 'Profit & loss', body: 'Net revenue, VAT collected, expenses and operating profit for the period.' },
      { name: 'Payments by method', body: 'Cash, card, transfer and online payments, for reconciling the drawer and bank statements.' },
      { name: 'Company accounts', body: 'The city ledger: balances moved to companies at check-out, less what they have paid.' },
      { name: 'Expenses', body: 'Recorded expenses by category and supplier.' },
      { name: 'Cashier shifts', body: 'Float, expected and counted cash, and any variance per shift.' },
    ],
    tasks: [
      {
        id: 'expense',
        title: 'Record an expense',
        steps: ['Open **Expenses** and fill in **Record an expense**', 'Enter **Date**, **Category**, **Description**, **Supplier**, **Amount (₦)**, **Paid by** and **Reference**', 'Save'],
      },
      {
        id: 'ledger',
        title: 'Record a company payment',
        steps: ['Open **Company accounts**', 'Click the company with an outstanding balance', 'Enter the amount, **Method** and **Reference** and save. Its balance goes down'],
      },
      {
        id: 'recon',
        title: 'Reconcile with the bank',
        steps: ['Open **Payments by method** and choose the dates', 'Compare each method’s total with the bank statement or drawer count', 'Investigate any difference via the folio or the audit log'],
      },
      { id: 'export', title: 'Export to your accounting package', steps: ['Choose the period', 'Click **Export journal** to download the CSV', 'Import the file into your accounting package'] },
    ],
    tips: ['All revenue is net of VAT and service charge.'],
    related: ['reports', 'folio', 'audit'],
  },
  {
    key: 'reports',
    title: 'Reports',
    href: '/staff/reports',
    summary: 'How the hotel is performing: occupancy, ADR, RevPAR, length of stay, revenue by department, source and rate plan, the 30-night forecast, best sellers and housekeeping productivity.',
    layout: [
      { name: 'Period', body: '7 days, 30 days, 90 days or 12 months.' },
      { name: 'KPIs', body: 'Occupancy, ADR, RevPAR, average length of stay, room revenue and total revenue.' },
      { name: 'Charts', body: 'Occupancy, average daily rate, revenue by department, source and rate plan.' },
      { name: 'Forecast · next 30 nights', body: 'Rooms already on the books (pace).' },
      { name: 'Daily revenue report', body: 'The same figures as the CSV export.' },
    ],
    tasks: [
      { id: 'read', title: 'Read the week’s performance', steps: ['Choose **7 days**', 'Compare Occupancy, ADR and RevPAR with the previous period', 'Check **Room revenue by booking source**. Direct channels avoid 15–18% OTA commission'] },
      { id: 'forecast', title: 'Spot weak nights ahead', steps: ['Look at **Forecast · next 30 nights**', 'Low nights are candidates for a promo code or a season discount in Rooms & rates'] },
      { id: 'export', title: 'Export or print', steps: ['Click **Export CSV** to download the figures (opens in Excel or Google Sheets)', 'Click **PDF** to print or save a PDF for the owners'] },
    ],
    tips: ['Figures include closed days only, up to last night’s audit.'],
    related: ['dashboard', 'rates', 'accounting'],
  },
  {
    key: 'rates',
    title: 'Rooms & rates',
    href: '/staff/rates',
    summary: 'Prices, restrictions, rooms and offers. Changes apply straight away to the booking website and to new bookings at the front desk.',
    layout: [
      { name: 'Rate calendar', body: 'Price per room type per day. Click a cell to change one day, or use Bulk update.' },
      { name: 'Seasons & weekends', body: 'Weekend uplift and date ranges that raise or lower every price.' },
      { name: 'Rate plans', body: 'What’s included (e.g. breakfast) and how it changes the rate.' },
      { name: 'Promo codes', body: 'Discounts guests enter on the website.' },
      { name: 'Room types / Rooms', body: 'Descriptions, photos, base rates, and each physical room.' },
    ],
    tasks: [
      {
        id: 'day',
        title: 'Change the price for one day',
        steps: ['On **Rate calendar**, click the day and room type', 'Choose **Set a fixed price**, **Set minimum stay** or **Close to new bookings**', 'Save. Use **Reset to standard** to undo'],
      },
      {
        id: 'bulk',
        title: 'Change many days at once',
        steps: ['Click **Bulk update**', 'Choose dates, room types and the **Change**: a price, a ± %, or minimum nights', 'Apply. For example, raise weekend prices for a conference'],
      },
      {
        id: 'season',
        title: 'Add a season',
        steps: ['Open **Seasons & weekends**', 'Add a season with a name (e.g. Christmas & New Year), **Start**, **End** and **Adjustment** %', 'Save. Every price in that range changes'],
      },
      {
        id: 'promo',
        title: 'Create a promo code',
        steps: ['Open **Promo codes**', 'Enter a **New code** (e.g. WEEKEND15), **% off**, **Valid until** and a note on who it’s for', 'Save. Guests can use it on the booking website'],
      },
      {
        id: 'room',
        title: 'Add a room or edit a room type',
        steps: ['Open **Rooms** to add a room number, floor and type, or switch **In service (sellable)** off', 'Open **Room types** to change description, amenities, photo, **Base rate per night (₦)** and **Sell online**'],
      },
    ],
    tips: ['Existing bookings keep the price they were booked at.', 'Stop-sell closes a date to new bookings without touching existing ones.'],
    related: ['reports', 'channels', 'reservations'],
  },
  {
    key: 'events',
    title: 'Events & banquets',
    href: '/staff/events',
    summary: 'Hall bookings, quotes, banquet event orders (BEO) and deposit schedules.',
    layout: [
      { name: 'Hall calendar · next 14 days', body: 'Solid bars are confirmed or contracted. Dashed bars are enquiries, quotes or tentative holds.' },
      { name: 'Events', body: 'Every event with space, date, guests, value, deposits paid and status.' },
      { name: 'Banquet event order', body: 'The BEO for the selected event: set-up, menu, times and notes for the kitchen and banqueting team.' },
    ],
    tasks: [
      {
        id: 'new',
        title: 'Book an event',
        steps: ['Click **New enquiry** and enter the **Event name**, **Client**, **Email**, **Phone**', 'Choose the **Hall**, **Date**, **Days**, **Times** and **Guests expected**', 'Enter the **Quote value (₦)** and **Status** (enquiry, quote, tentative, confirmed)', 'Fill in **Set-up** and **Menu** for the BEO and save'],
      },
      {
        id: 'deposit',
        title: 'Record a deposit',
        steps: ['Open the event and find the **Deposit schedule** (50% on signing, 50% balance)', 'Record the payment with **Amount (₦)**, **Method** and **Reference**', 'Overdue deposits are flagged'],
      },
    ],
    tips: ['Print the BEO for the kitchen and banqueting teams before the event.'],
    related: ['accounting'],
  },
  {
    key: 'channels',
    title: 'Channel manager',
    href: '/staff/channels',
    summary: 'One place to manage prices and availability on every booking site (Booking.com, Expedia and others), so the hotel never sells the same room twice.',
    layout: [
      { name: 'Channels', body: 'Each OTA with status, commission and share of room revenue.' },
      { name: 'Room mapping', body: 'How each channel names your room types.' },
      { name: 'Availability that would be sent', body: 'Rooms left per night, from the live calendar.' },
      { name: 'Rate parity, next 7 days', body: 'Your website price compared with what each OTA shows.' },
    ],
    tasks: [
      { id: 'map', title: 'Map room types to a channel', steps: ['Open **Room mapping**', 'Match each OTA room name to **Your room type**', 'Save'] },
      { id: 'parity', title: 'Check rate parity', steps: ['Look at **Rate parity, next 7 days**', 'Any channel not **In parity** is showing a different price. Fix it in Rooms & rates or on the OTA'] },
    ],
    tips: ['Runs in test mode until a certified channel provider is subscribed. Nothing is sent to OTAs yet.'],
    related: ['rates', 'reports'],
  },
  {
    key: 'hr',
    title: 'Staff & HR',
    href: '/staff/hr',
    summary: 'Staff records, duty rosters, leave, payroll preparation with payslips, and the staff log.',
    layout: [
      { name: 'People', body: 'Every staff member with role, department, start date and salary.' },
      { name: 'Roster', body: 'The duty roster. Tap a cell to change the shift.' },
      { name: 'Leave', body: 'Leave requests from staff, to approve or reject.' },
      { name: 'Payroll', body: 'Prepare a month’s payroll, review, approve and print payslips.' },
      { name: 'Staff log', body: 'Commendations, warnings and incidents.' },
    ],
    tasks: [
      { id: 'roster', title: 'Set the duty roster', steps: ['Open **Roster**', 'Tap a cell to change that person’s shift for that day', 'Changes save straight away. Staff see their next 7 days in My account'] },
      { id: 'leave', title: 'Approve leave', steps: ['Open **Leave**', 'Review the dates and reason', 'Click **Approve** or reject. Approved leave clears their roster'] },
      {
        id: 'payroll',
        title: 'Run payroll',
        steps: ['Open **Payroll** and choose the **Month**', 'Click **Prepare payroll**: basic + 10% allowances, less 8% pension and PAYE (estimated)', 'Review each line, then **Approve**', 'Open each **Payslip** and **Print**'],
      },
      { id: 'log', title: 'Record a commendation or warning', steps: ['Open **Staff log** and click **Add an entry**', 'Choose the **Staff member**, **Type** and write a **Note**', 'Save'] },
    ],
    tips: ['To create a staff login, use Settings → Staff accounts, or Add staff here.'],
    related: ['settings', 'account'],
  },
  {
    key: 'audit',
    title: 'Audit log',
    href: '/staff/audit',
    summary: 'Every booking, payment, void, sign-in change and status change, with the person who made it and when. It can’t be edited or deleted.',
    layout: [{ name: 'Filters', body: 'Search actions, guests and references. Filter by module and staff member.' }, { name: 'Entries', body: 'Time, staff, module, action and detail.' }],
    tasks: [
      { id: 'investigate', title: 'Investigate a void or refund', steps: ['Choose the module (e.g. Billing)', 'Search the booking code or guest name', 'Read who did it, when, why, and whether a manager PIN approved it'] },
    ],
    tips: ['Look out for repeated voids or discounts by the same person.'],
    related: ['accounting', 'settings'],
  },
  {
    key: 'settings',
    title: 'Settings',
    href: '/staff/settings',
    summary: 'Property details, taxes and policies, who can see what, staff accounts, approvals, security, email, backup, and the website gallery and reviews.',
    layout: [
      { name: 'Property', body: 'Hotel name, contacts, bank details and social links.' },
      { name: 'Taxes & policies', body: 'Service charge, VAT, levy, early/late fees, happy hour and loyalty, plus the published cancellation policy.' },
      { name: 'Roles & permissions', body: 'Which screens each role can open.' },
      { name: 'Staff accounts', body: 'Add, edit, deactivate and reset staff logins.' },
      { name: 'Approvals & security', body: 'Which actions need a manager PIN, session length, idle sign-out and email codes.' },
      { name: 'Email & data', body: 'Test email, daily report, and full backup download.' },
      { name: 'Website gallery / Guest reviews', body: 'Homepage photos and reviews.' },
    ],
    tasks: [
      {
        id: 'staff',
        title: 'Add a staff member',
        steps: ['Open **Staff accounts** and click **Add staff**', 'Enter name, work email, job title and **System role**', 'Save. They get a temporary password by email and must change it at first sign-in'],
        tip: 'Deactivate leavers instead of deleting them. Their history stays in the audit log.',
      },
      {
        id: 'perms',
        title: 'Change what a role can see',
        steps: ['Open **Roles & permissions**', 'Tick or untick a screen for each role', 'Changes apply immediately. Managers always have full access'],
      },
      {
        id: 'approvals',
        title: 'Decide what needs manager approval',
        steps: ['Open **Approvals & security**', 'Under **Approval rules**, switch voids, discounts and refunds on or off', 'Set **Session length**, **Idle sign-out** and which roles need an email code at sign-in'],
      },
      {
        id: 'taxes',
        title: 'Change taxes or the cancellation policy',
        steps: ['Open **Taxes & policies**', 'Edit **Service charge (%)**, **VAT (%)**, **Consumption levy (%)**', 'The **Cancellation policy** panel shows the hotel’s published policy (non-refundable payments, date changes before check-in time, no-shows after it). It is set by management and shown on the website’s Hotel policies page', 'Save. Applies to every new folio, quote and receipt'],
      },
      { id: 'backup', title: 'Download a backup', steps: ['Open **Email & data**', 'Click **Download full backup** for a full copy of the data'] },
    ],
    tips: ['Every settings change is logged.'],
    related: ['hr', 'audit', 'rates'],
  },
  {
    key: 'account',
    title: 'My account',
    href: '/staff/account',
    summary: 'Your own password, approval PIN (managers), roster for the next 7 days, and leave requests.',
    layout: [
      { name: 'Profile', body: 'Your name, role and email.' },
      { name: 'Change password', body: 'Change your sign-in password.' },
      { name: 'Approval PIN', body: 'Managers: the PIN other staff ask you to enter to approve voids, discounts and refunds.' },
      { name: 'My roster · next 7 days', body: 'Your shifts.' },
      { name: 'Request leave', body: 'Ask for leave. The manager approves it in Staff & HR.' },
    ],
    tasks: [
      { id: 'password', title: 'Change your password', steps: ['Open **My account** (click your name in the sidebar)', 'Enter your current password and the new one twice', 'Save'] },
      { id: 'pin', title: 'Set your approval PIN', roles: ['manager'], steps: ['Under **Approval PIN**, enter a **New PIN (4–6 digits)** and **Repeat PIN**', 'Save. Never tell staff your PIN. Type it in yourself'] },
      { id: 'leave', title: 'Request leave', steps: ['Under **Request leave**, choose the **Type**, dates and **Reason**', 'Submit. You’ll see the status here once the manager decides'] },
    ],
    tips: ['Forgot your password? Use “Forgot password” on the sign-in page.'],
    related: ['basics', 'hr'],
  },
]

export const GUIDE_BY_KEY = Object.fromEntries(SCREEN_GUIDES.map((g) => [g.key, g])) as Record<GuideKey, ScreenGuide>

/** Map a staff path to the guide that explains it. */
export function guideForPath(pathname: string): GuideKey {
  const seg = pathname.replace(/^\/staff\/?/, '').split('/')[0] ?? ''
  if (seg in GUIDE_BY_KEY) return seg as GuideKey
  return 'basics'
}

/* ── How things flow ──────────────────────────────────────────────────────── */

export interface FlowStage {
  id: string
  label: string
  body: string
  who: string
  href?: string
}

export const FLOWS: { id: string; title: string; summary: string; stages: FlowStage[] }[] = [
  {
    id: 'stay',
    title: 'A guest’s stay',
    summary: 'From the first booking to the thank-you survey.',
    stages: [
      { id: 'book', label: 'Booked', body: 'Created from the website, a phone call, an OTA or a walk-in. Shows on the calendar as Confirmed. The guest gets a confirmation email, and two days before arrival an online check-in link.', who: 'Front office · website', href: '/staff/reservations' },
      { id: 'arrive', label: 'Arriving', body: 'Appears in today’s Arrivals. Housekeeping prioritises the room. A balance due on arrival is highlighted.', who: 'Front office · housekeeping', href: '/staff/front-desk' },
      { id: 'in', label: 'In house', body: 'Checked in with ID, signature and deposit. Charges from the restaurant, minibar and spa land on the folio. The night audit posts the room charge each night.', who: 'Every department', href: '/staff/front-desk?tab=inhouse' },
      { id: 'settle', label: 'Settling', body: 'On the departure day the folio is reviewed and paid, or moved to the company’s city ledger. Check-out is blocked until the balance is zero.', who: 'Front office', href: '/staff/front-desk?tab=departures' },
      { id: 'out', label: 'Checked out', body: 'The final invoice is issued, loyalty points are added and a survey is sent. The room turns dirty and a cleaning task appears.', who: 'Front office → housekeeping' },
      { id: 'feedback', label: 'Feedback', body: 'Survey scores appear in Guests → Feedback and on the dashboard. A score of 3 or less opens a complaint.', who: 'Management', href: '/staff/guests' },
    ],
  },
  {
    id: 'room',
    title: 'A room’s day',
    summary: 'How a room becomes sellable again.',
    stages: [
      { id: 'dirty', label: 'Dirty', body: 'After check-out, or a stay-over clean created by the night audit. A task appears on the housekeeping board.', who: 'Automatic' },
      { id: 'cleaning', label: 'Cleaning', body: 'The attendant taps Start cleaning. The card turns gold with a timer.', who: 'Housekeeping', href: '/staff/housekeeping' },
      { id: 'clean', label: 'Clean', body: 'Mark clean. The room can be sold. A supervisor may still inspect it.', who: 'Housekeeping' },
      { id: 'inspected', label: 'Inspected', body: 'Checklist passed with photos where needed. The best state a room can be in before a guest arrives.', who: 'Housekeeping supervisor' },
      { id: 'ooo', label: 'Out of order', body: 'Blocked by a fault ticket. Off sale until maintenance resolves it, then it goes back to Dirty to be cleaned.', who: 'Maintenance', href: '/staff/maintenance' },
    ],
  },
  {
    id: 'money',
    title: 'Where the money goes',
    summary: 'How a charge becomes revenue in the books.',
    stages: [
      { id: 'charge', label: 'Charge', body: 'Posted by the night audit (room), the till (restaurant/bar), housekeeping (minibar), services or the front desk. Always net of tax.', who: 'Every department' },
      { id: 'folio', label: 'Folio', body: 'The guest’s running bill. Service charge, VAT and levy are calculated on the total.', who: 'Front office', href: '/staff/front-desk?tab=inhouse' },
      { id: 'pay', label: 'Payment', body: 'Cash, card, transfer, Paystack online link, or split. Company guests can go to the city ledger.', who: 'Front office · guest online' },
      { id: 'ledger', label: 'City ledger', body: 'Balances owed by companies. Accounts records their payments.', who: 'Accounts', href: '/staff/accounting' },
      { id: 'books', label: 'Books', body: 'Night audit locks the day. Accounting shows P&L and payments by method. Reports show ADR and RevPAR. Export to CSV.', who: 'Accounts · management', href: '/staff/reports' },
    ],
  },
]

/* ── Glossary ─────────────────────────────────────────────────────────────── */

export const GLOSSARY: { term: string; body: string; guide?: GuideKey }[] = [
  { term: 'ADR', body: 'Average daily rate. Room revenue ÷ rooms sold. What an average occupied room earned per night.', guide: 'reports' },
  { term: 'RevPAR', body: 'Revenue per available room. Room revenue ÷ rooms available. Combines how full you are with how much you charge.', guide: 'reports' },
  { term: 'Occupancy', body: 'Rooms sold ÷ rooms available, as a percentage. Out-of-order rooms are not available.', guide: 'reports' },
  { term: 'Folio', body: 'A guest’s bill for their stay: all charges, payments and the balance.', guide: 'folio' },
  { term: 'City ledger', body: 'Money owed to the hotel by companies and agents, moved there from folios at check-out.', guide: 'accounting' },
  { term: 'Night audit', body: 'The daily close. Posts room charges, releases no-shows, locks the figures, emails the report and moves the business date on. Runs at 03:00 automatically if nobody runs it.', guide: 'dashboard' },
  { term: 'Business date', body: 'The hotel’s working day. It changes when the night audit runs, not at midnight.', guide: 'dashboard' },
  { term: 'No-show', body: 'A guest who didn’t arrive by the night audit. The booking is released and the room goes back on sale.' },
  { term: 'Walk-in', body: 'A guest who arrives without a booking.', guide: 'front-desk' },
  { term: 'OOO (out of order)', body: 'A room blocked from sale because of a fault.', guide: 'maintenance' },
  { term: 'Stay-over', body: 'A daily clean for a room whose guest is staying another night.', guide: 'housekeeping' },
  { term: 'Inspection', body: 'A supervisor’s checklist check after a clean, before the room goes back on sale.', guide: 'housekeeping' },
  { term: 'Void', body: 'Cancelling a charge posted by mistake. Stays visible and is logged. May need a manager PIN.', guide: 'folio' },
  { term: 'Manager PIN', body: 'A manager’s personal 4–6 digit code, typed in by the manager to approve voids, discounts or refunds made by other staff.', guide: 'account' },
  { term: 'Rate plan', body: 'A price variant such as the Standard rate (breakfast included) or Corporate, with its own price adjustment.', guide: 'rates' },
  { term: 'Season', body: 'A date range where every price goes up or down by a percentage.', guide: 'rates' },
  { term: 'Stop-sell', body: 'Closing a date to new bookings. Existing bookings are untouched.', guide: 'rates' },
  { term: 'Minimum stay', body: 'The fewest nights a guest arriving on that date must book.', guide: 'rates' },
  { term: 'Promo code', body: 'A discount code guests type on the booking website.', guide: 'rates' },
  { term: 'OTA', body: 'Online travel agency, such as Booking.com or Expedia. They charge commission, usually 15–18%.', guide: 'channels' },
  { term: 'Rate parity', body: 'Your price being the same on every channel as on your own website.', guide: 'channels' },
  { term: 'Group block', body: 'Rooms held for a group (wedding, conference) until a rooming list cut-off.', guide: 'reservations' },
  { term: 'Waitlist', body: 'Guests waiting for a sold-out date, contacted when a room opens.', guide: 'reservations' },
  { term: 'Tape chart', body: 'The reservations calendar: rooms down the side, nights across the top.', guide: 'reservations' },
  { term: 'BEO', body: 'Banquet event order. The working sheet for an event: set-up, menu, times and notes.', guide: 'events' },
  { term: 'Par level', body: 'The minimum stock you want to hold. Below par triggers a reorder alert.', guide: 'inventory' },
  { term: 'Purchase order (PO)', body: 'An order sent to a supplier. Received against when the delivery arrives.', guide: 'inventory' },
  { term: 'Recipe', body: 'The ingredients a menu item uses. Selling it deducts them from stock.', guide: 'inventory' },
  { term: 'Variance', body: 'The difference between what the system expected and what was counted, for stock or cash.', guide: 'accounting' },
  { term: 'Cashier shift', body: 'A period of handling cash, from opening float to counted close. Differences show as variance.', guide: 'accounting' },
  { term: 'Service charge & VAT', body: 'Added on top of net prices on every folio, quote and receipt. Rates are set in Settings.', guide: 'settings' },
  { term: 'Loyalty points', body: 'Earned per ₦1,000 spent and added at check-out. Can be redeemed on the folio.', guide: 'folio' },
  { term: 'NDPA', body: 'Nigeria Data Protection Act. Guests can ask for their data or for it to be erased.', guide: 'guests' },
  { term: 'Audit log', body: 'A permanent record of every change, with who made it and when.', guide: 'audit' },
]

/* ── Troubleshooting ─────────────────────────────────────────────────────── */

export const FAQ: { q: string; a: string; roles?: Role[] }[] = [
  { q: 'I see “Not available for your role”.', a: 'Your role can’t open that screen. The general manager decides access in Settings → Roles & permissions. Use Go to my workspace to get back.' },
  { q: 'Check-out won’t let me finish.', a: 'The folio still has a balance. Take payment, or move it to the company’s city ledger, until it reads Paid in full.', roles: ['frontdesk', 'manager'] },
  { q: 'It asks for a manager PIN.', a: 'Voids, discounts and refunds need a manager’s approval when the hotel has switched it on. Ask a manager to type their own PIN. Never share PINs.', roles: ['frontdesk', 'restaurant', 'manager'] },
  { q: 'A room I need shows as dirty.', a: 'Check the housekeeping board. If it’s urgent, ask housekeeping to start it, or assign it as a task.', roles: ['frontdesk', 'manager'] },
  { q: 'Post to room can’t find the guest.', a: 'Only guests who are checked in appear. Check the room number and the surname spelling.', roles: ['restaurant', 'manager'] },
  { q: 'The top bar says Offline.', a: 'Your device lost connection. Housekeeping and till actions are queued and sent automatically when you’re back. Other screens need the connection.' },
  { q: 'I was signed out on my own.', a: 'The console signs out idle sessions on shared machines. Sign back in. Your work was saved.' },
  { q: 'A guest paid online but the folio doesn’t show it.', a: 'Online payments post once Paystack confirms them, usually within seconds. A sweep every morning catches any that were missed. Don’t take the payment twice.', roles: ['frontdesk', 'accountant', 'manager'] },
  { q: 'I forgot my password.', a: 'Use Forgot password on the sign-in page. A reset link is emailed to you.' },
  { q: 'Stock counts don’t match.', a: 'Check the Movements tab for missing issues or wastage, and make sure menu recipes use the right quantities.', roles: ['storekeeper', 'restaurant', 'manager'] },
]

/* ── Search ───────────────────────────────────────────────────────────────── */

export type HelpHit = { kind: 'guide' | 'task' | 'term' | 'faq'; title: string; sub: string; guide?: GuideKey; task?: string; text: string }

/** Everything searchable, flattened once. */
export const HELP_INDEX: HelpHit[] = [
  ...SCREEN_GUIDES.flatMap((g) => [
    { kind: 'guide' as const, title: g.title, sub: 'Screen guide', guide: g.key, text: `${g.title} ${g.summary}` },
    ...g.tasks.map((t) => ({ kind: 'task' as const, title: t.title, sub: g.title, guide: g.key, task: t.id, text: `${t.title} ${t.when ?? ''} ${t.steps.join(' ')} ${g.title}` })),
  ]),
  ...GLOSSARY.map((t) => ({ kind: 'term' as const, title: t.term, sub: 'Glossary', guide: t.guide, text: `${t.term} ${t.body}` })),
  ...FAQ.map((f) => ({ kind: 'faq' as const, title: f.q, sub: 'Troubleshooting', text: `${f.q} ${f.a}` })),
]

export function searchHelp(q: string, limit = 12): HelpHit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const scored: { hit: HelpHit; score: number }[] = []
  for (const hit of HELP_INDEX) {
    const title = hit.title.toLowerCase()
    const text = hit.text.toLowerCase()
    if (!words.every((w) => text.includes(w))) continue
    let score = words.reduce((s, w) => s + (title.includes(w) ? 3 : 1), 0)
    if (title.startsWith(words[0]!)) score += 2
    if (hit.kind === 'task') score += 1
    scored.push({ hit, score })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.hit)
}
