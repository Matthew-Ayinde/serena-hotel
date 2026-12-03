# Serena Hotel and Suites â€” build checklist

Base spec: `REBUILD_PROMPT.md` + proposal HMS-2026-014, with the agreed overrides
(real backend, MongoDB, Gmail SMTP, Ably, Upstash, Cloudinary, gold #EFBA0A theme,
5 room types Ã— 30 rooms, public website, PWA, tests).

## 0. Foundation
- [x] Dependencies installed (latest Next 16.4.x, React 19.3, mongodb, zod, nodemailer, ably, upstash, cloudinary, jose, bcryptjs, zustand, recharts, lucide, date-fns, vitest, playwright)
- [x] `.env.example` documenting every key, with safe fallbacks when a key is missing
- [x] Design system: gold + white tokens, dark mode (no flash), fonts, primitives
- [x] Root layout, metadata, theme toggle

## 1. Domain logic (shared, pure, unit-tested)
- [x] Types, Lagos-time dates, formatting
- [x] Pricing & taxes (editable service charge / VAT)
- [x] Rate book (base, weekend uplift, seasons, day overrides, stop-sell, min stay, promos, long-stay)
- [x] Availability & double-booking prevention
- [x] Room state, guest duplicates & stats, loyalty points

## 2. Server
- [x] Mongo connection, collections, indexes, transactions with per-room locks
- [x] Auto-seed on empty DB (150 rooms, ~150 guests, live-looking occupancy, 60 days history)
- [x] Auth: email + password, 6-digit email 2FA, sessions (12 h / 30 min idle), forced password change, reset by email, rate limiting
- [x] Roles & editable permissions, per-manager approval PINs
- [x] Audit log (immutable) on every command
- [x] Command dispatcher (all mutations) + delta sync endpoint
- [x] Realtime: Ably publish + token auth, polling fallback
- [x] Email: Gmail SMTP, branded HTML templates, console fallback
- [x] Uploads: Cloudinary (ID scans, inspection photos), fallback
- [x] Night audit (manual + Vercel cron 03:00 Lagos), advances business date, no-show release, daily stats, daily report email

## 3. Staff app (Phase 1 â€” core)
- [x] Sign-in, 2FA code, change/forgot password
- [x] Shell: sidebar, mobile drawer, top bar, role guard, notifications, offline banner
- [x] Dashboard
- [x] Front desk (arrivals, departures, in house, room board, requests, shift handover)
- [x] Reservations tape chart (drag & drop, unassigned lane, groups, waitlist)
- [x] New reservation / walk-in, reservation drawer, amend, cancel with policy fee
- [x] Check-in (ID upload, room choice, deposit, signature, key cards simulated)
- [x] Folio: charges, split payments, voids with PIN, refunds, discounts, city ledger, invoice, check-out, payment links
- [x] Guests: list, profile, merge, VIP, blacklist, consent, NDPA export/erase, corporate accounts, loyalty
- [x] Rooms & rates: rate calendar, bulk update, room types (editable), rooms (add/edit), seasons, promos
- [x] Reports: occupancy, ADR, RevPAR, LOS, revenue by dept/source/plan, forecast, CSV/PDF
- [x] Audit log
- [x] Settings: property, taxes, roles & permissions, staff accounts, approvals, security, email test, backup export

## 4. Staff app (Phase 2 â€” operations)
- [x] Housekeeping (mobile board, tasks, inspection checklists + photos, lost & found, minibar)
- [x] Maintenance tickets (block rooms, return to service, preventive schedule)
- [x] Restaurant & bar POS (tables, kitchen/bar tickets, split bills, happy hour, post to room, receipts 58/80 mm, reprints logged, stock deduction)
- [x] Menu management
- [x] Inventory (stores, movements, transfers, wastage, counts & variance, purchase orders, receiving, reorder alerts)
- [x] Cashier shifts
- [x] Extra services (spa, gym, tours, transport, laundry) posting to room
- [x] Basic accounting (revenue by dept, expenses, receivables, cash/bank reconciliation, P&L, CSV export)

## 5. Staff app (Phase 3 â€” growth)
- [x] Channel manager (simulated sync, mapping, parity alerts, commission report)
- [x] Events & banquets (halls, quotes, BEO, deposit schedule)
- [x] HR (staff records, rosters, leave, payroll prep & payslips, incidents)
- [x] Guest communication (surveys, complaints, loyalty, upsells)
- [x] Key-lock (simulated encode/cancel at check-in/out)

## 6. Public website
- [x] Home, About Us, Our Services, Rooms (+ room detail), Contact Us (form â†’ email, Google map)
- [x] Booking engine `/book` (live prices, promos, extras, simulated Paystack, confirmation email)
- [x] Guest portal (ref + email + emailed code; view, pay balance, pre-check-in, cancel, change dates, survey)
- [x] SEO: metadata per page, Open Graph, sitemap, robots, JSON-LD (Hotel)
- [x] Stock photos downloaded into `public/`

## 7. Platform
- [x] PWA manifest + icons + service worker (offline shell) + offline queue for POS/housekeeping
- [x] Responsive at every width (320 â†’ 1920), checked screen by screen
- [x] Performance: static public pages, lazy charts, small working set, no memory leaks
- [x] Unit tests (Vitest) + e2e (Playwright)
- [x] README (setup, env, deploy to Vercel, cron)
- [x] `npm run build` clean, review pass, iterate
