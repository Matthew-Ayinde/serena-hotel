# Serena Hotel & Suites — Hotel Management System

The hotel's public website, direct booking engine, guest portal and staff system in one Next.js app, backed by MongoDB.

| Part | Where | Who |
|---|---|---|
| Public website (Home, Rooms, Services, About, Contact) | `/` | Guests, search engines |
| Booking engine (live prices, promo codes, extras, Paystack) | `/book` | Guests |
| Guest portal (pay a balance, check in online, change dates, cancel) | `/manage` | Guests (booking reference + email + emailed code) |
| Staff system (20 screens) | `/staff` | Staff (email + password, plus an emailed code for sensitive roles) |

## 1. Set up

Requirements: Node.js 20 or later, and a MongoDB Atlas cluster (any tier, including the free M0, supports the transactions this app uses).

```bash
npm install
cp .env.example .env.local   # then fill it in (see below)
npm run dev                  # http://localhost:3000
```

The **first request seeds an empty database**: 5 room types × 30 rooms, rates, menu, stock, staff accounts and (unless `SEED_SAMPLE_DATA=false`) realistic sample guests, bookings and 60 days of history. To start again from scratch, drop the database in Atlas.

### First sign-in

Go to `/staff/login` and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. You will be asked for a 6-digit code (emailed; shown on screen while email is not configured) and then to choose your own password. Sample staff accounts use `SEED_STAFF_PASSWORD` and must also change it.

Then, as the general manager:
1. **My account** → set your personal approval PIN (needed to approve other staff's voids, discounts and refunds).
2. **Settings** → property details, taxes, staff accounts (add real staff, deactivate the samples), roles and permissions, email test.
3. **Rooms & rates** → room types, rooms, base rates, seasons, rate plans and promo codes.

### Environment variables

All are documented in `.env.example`. Only these are required:

| Key | What |
|---|---|
| `MONGODB_URI` | Atlas connection string. In Atlas → Network Access, allow your server (on Vercel: `0.0.0.0/0`). |
| `MONGODB_ALLOW_STANDALONE` | Leave unset. Production refuses to start on a standalone MongoDB (no transactions, so double bookings could slip through). Set to `1` only to accept that risk. |
| `AUTH_SECRET` | Long random string. `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first general manager account. |
| `NEXT_PUBLIC_SITE_URL` | Public URL, used in emails, links and the sitemap. |
| `CRON_SECRET` | Protects the scheduled jobs. |

Optional services fall back gracefully when their keys are empty:

| Service | Keys | Without it |
|---|---|---|
| Gmail SMTP | `SMTP_USER`, `SMTP_PASS` (a Google **App Password**), `MAIL_FROM`, `HOTEL_NOTIFY_EMAIL` | Emails are printed to the server log and sign-in codes are shown on screen. |
| Ably (live updates) | `ABLY_API_KEY` | Devices check for changes every 5 seconds instead. |
| Upstash Redis (rate limiting) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Limits are kept in memory per server instance. |
| Cloudinary (ID scans, photos) | `CLOUDINARY_*` | Small images (under 900 KB) are stored in MongoDB. |
| Paystack | `PAYSTACK_SECRET_KEY` (`sk_test_…` or `sk_live_…`) | Development: payments are simulated. Production: online payment is switched off and guests are asked to call. |

### Daily closeout

The business day starts at 05:00 Lagos time. Reconcile arrivals and sync devices before the cutoff. At 05:00 staff operations pause until a manager or front desk user reviews Night Audit and confirms the previous date. Each confirmation advances exactly one day. When several days are overdue, review them in order. The close posts room charges, releases no-shows, records daily figures, prepares stay-over cleaning tasks and sends the daily report when enabled. Other staff devices resume on sync. Online guest services remain available.

## 2. Deploy to Vercel

1. Import the repository in Vercel and add the environment variables above (Production and Preview).
2. Deploy. `vercel.json` schedules the daily maintenance job using `CRON_SECRET`.
   - **07:00 Lagos** — pre-arrival emails (online check-in link) two days before arrival, preventive-maintenance reminders, and a sweep that completes any Paystack payment left unconfirmed.
3. Point the domain at Vercel and set `NEXT_PUBLIC_SITE_URL` to it.
4. Paystack: in the dashboard (Settings → API Keys & Webhooks) set the **Webhook URL** to `https://<your-domain>/api/paystack/webhook` (separately for test and live mode).

### How online payment works

Guests pay in Paystack's popup, with a fallback to Paystack's hosted page. This applies to new website bookings, balances paid in the guest portal (`/manage`) and staff payment links (`/pay/…`). Amounts are always computed on the server. A booking is created, or a payment posted to the folio, only after the server has verified the transaction with Paystack (status, amount in kobo, NGN). The browser callback, the signed webhook and the daily cron can all confirm the same payment, and it is posted exactly once. If a room sells out while the guest is paying, the payment is refunded automatically through Paystack and the hotel is emailed.

## 3. What the system does

**Front office** — dashboard, arrivals/departures/in-house lists, room board, guest requests and complaints, daily notes and cash counts; drag-and-drop tape chart with an Unassigned lane, group blocks and a waitlist; reservations with live availability and double-booking prevention (enforced in database transactions, safe under simultaneous bookings); 3-step check-in with ID upload and signature; folios with split payments, discounts, voids and refunds (manager PIN), payment links, pro-forma and final invoices; check-out blocked until settled.

**Housekeeping access** — In Settings → Staff accounts, give each authorised supervisor the Housekeeping & maintenance supervisor system role. On first use after upgrading, Maintenance accounts move to this role and must sign in again. Room attendants retain account access only. The job title alone grants no permissions. Managers and housekeeping supervisors have full housekeeping access. Either can complete tasks directly without any attendant accounts. Unassigned work is credited to the person who completes it. Front desk can submit requests and see room status. Before upgrading, sync any offline work on each device because the new offline queue is per account.

**Operations** — mobile housekeeping board (tasks, inspection checklists with photos, minibar, lost & found); maintenance tickets that block rooms, preventive schedule; restaurant & bar till with kitchen/bar tickets, happy hour, split bills, post-to-room with surname check, 58/80 mm thermal receipts and logged reprints, recipe-based stock deduction; spa, gym, tours and transport bookings charged to the room.

**Business** — inventory across four stores (movements, counts, wastage, purchase orders and receiving, reorder alerts); accounting (P&L, payments by method for reconciliation, expenses, journal CSV export); reports (occupancy, ADR, RevPAR, length of stay, revenue by department, source and rate plan, 30-night forecast, best sellers, housekeeping productivity, CSV and PDF); staff & HR (records, payroll preparation and payslips, staff log).

**Administration** — rooms, room types, rate calendar, seasons, rate plans, promo codes; property settings, taxes and policies; per-role screen access; staff accounts, password resets and manager PINs; sign-in policy (session length, idle sign-out, which roles need email codes); approval rules; full JSON backup; an immutable audit log of every change.

**Guests** — profiles with stay history, preferences, VIP and blacklist, duplicate detection and merging, loyalty points, NDPA export and erasure, post-stay surveys (low scores open a complaint).

**Platform** — installable PWA, offline page, housekeeping and till actions queued while offline; light and dark themes; responsive from phones to wide screens; SEO (per-page metadata, Open Graph, JSON-LD, sitemap, robots).

### Simulated for now

WhatsApp messages, key-card encoding, and the kitchen/bar ticket printers (receipts print through the browser on any installed thermal printer).

## 4. Tests

```bash
npm test                 # unit tests: taxes, rates, availability, permissions, duplicates
npm run db:test          # terminal 1: throwaway MongoDB replica set on port 27099
# terminal 2: build and start against it, with SMTP unset
MONGODB_URI="mongodb://127.0.0.1:27099/?replicaSet=testset" MONGODB_DB=serena_e2e AUTH_SECRET=test-secret-test-secret-test npm run build && npm start
BASE=http://localhost:3000 npm run test:e2e   # end-to-end checks across the whole stay (Paystack simulated)
# double booking: many guests race for the last room of a type at once; exactly one may win
BASE=http://localhost:3000 MONGODB_URI="mongodb://127.0.0.1:27099/?replicaSet=testset" MONGODB_DB=serena_e2e npm run test:concurrency

# Paystack flow against a mock Paystack API (started by the script on port 4010):
# start the server as above, adding PAYSTACK_SECRET_KEY=sk_test_e2e PAYSTACK_API_BASE=http://127.0.0.1:4010 NEXT_PUBLIC_SITE_URL=http://localhost:3000, then
BASE=http://localhost:3000 MONGODB_URI="mongodb://127.0.0.1:27099/?replicaSet=testset" MONGODB_DB=serena_e2e AUTH_SECRET=test-secret-test-secret-test PAYSTACK_SECRET_KEY=sk_test_e2e npm run test:paystack
```

## 5. Project layout

```
app/(site)/            public website, booking engine, guest portal
app/staff/             staff sign-in and the 20 staff screens
app/api/               auth, staff sync/actions/queries, public booking, portal, cron
components/            UI kit, staff flows (check-in, folio, drawer…), site components
lib/                   shared domain logic (pricing, rates, availability, dates, permissions)
lib/server/            database, auth, email, realtime, seed, night audit, Paystack (paystack.ts, payments.ts)
lib/server/commands/   every change to the data: validated, permission-checked, transactional, audited
lib/client/            device store with delta sync, offline queue, hooks
```
