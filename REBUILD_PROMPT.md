# Build prompt: Hotel Management System (HMS) clickable prototype

You are a senior front-end engineer. Build, from an empty folder, a **complete, working replica** of the project described below: a browser-only, clickable prototype of a hotel property-management system (PMS) for a Lagos hotel, used for a 30–40 minute client sales demo.

This document is the **single source of truth**. It covers the stack and config, design system, data model, every business rule, every screen, every role, every message shown to the user, the seed data, SEO and metadata, and the demo script that must work end to end. Where a section says **verbatim**, copy the code exactly. Everything else is a specification you must implement faithfully: same behaviour, same copy (wording, punctuation, `·` separators, `–` dashes, `₦` and `−` signs), same layout and the same quirks.

> **Rules for you, the coding agent**
> 1. Do not invent features, pages, libraries, backends, auth, tests or SEO additions that are not described here. Where something looks like a gap (for example no per-page `<title>`), replicate the gap. §20 lists the known quirks you must keep.
> 2. Do not "improve" copy. Strings in `code` or quotes are user-visible text and must match exactly.
> 3. All data lives in the browser. There is **no server, no API routes, no database, no real payments, email or WhatsApp**.
> 4. Use exactly the dependency versions in §2. This is **Next.js 16.4.3**, which differs from older Next.js. Read §2.4 before writing code, and consult `node_modules/next/dist/docs/` when unsure.
> 5. When finished, run every acceptance check in §22. `npm run build` must succeed with zero TypeScript errors.

---

## Table of contents

1. Product overview
2. Tech stack, config files and Next.js 16 specifics
3. Folder and file structure
4. Design system (tokens, fonts, global CSS, primitives)
5. Data model (`lib/types.ts`, verbatim)
6. Client configuration (`lib/config.ts`, verbatim)
7. Pure domain logic (`lib/*.ts`, verbatim)
8. Seed data (`lib/seed.ts`, verbatim)
9. State management (`lib/store.ts`): persistence, sync, every action
10. React hooks (`lib/hooks.ts`, verbatim)
11. App shell, routing, roles and permissions
12. Shared components
13. Shared flows: new reservation, reservation drawer, check-in, folio and invoice, guest profile
14. Screens: login, dashboard, front desk, reservations, guests, housekeeping, POS, reports, rates, audit, settings
15. Later-phase preview screens: inventory, channel manager, events
16. Guest-facing booking website (`/book`)
17. Audit log catalogue (every entry the system writes)
18. SEO, metadata and accessibility
19. Responsive behaviour and print
20. Known quirks to preserve
21. README (verbatim) and the demo script
22. Acceptance checklist

---

## 1. Product overview

- **What it is:** a front-end-only prototype of a proposed hotel management system (proposal **HMS-2026-014**) for **Serena Hotel and Suites**, Victoria Island, Lagos, Nigeria. It is shown to the hotel's owners in a live demo. All data is fake and stored in the browser.
- **Currency and locale:** Nigerian naira (₦), `en-NG` number formatting, no decimals. Dates are `YYYY-MM-DD` strings. UI language is British English ("colour", "cancelled", "licence").
- **Taxes:** 10% service charge on the net amount, then 7.5% VAT on (net + service). Charges are stored **net**; taxes are always computed at folio or quote level.
- **Property:** 24 rooms on 3 floors, 3 room types (Standard, Deluxe King, Executive Suite).
- **Who uses it** (four sign-in roles, no passwords):

  | User | Title | Role id | Home screen | What they see by default |
  |---|---|---|---|---|
  | Adaeze Okafor (AO) | General Manager | `manager` | `/dashboard` | Everything |
  | Tunde Bakare (TB) | Front Office Agent | `frontdesk` | `/front-desk` | Dashboard, front desk, folios, reservations, guests, housekeeping |
  | Grace Eze (GE) | Room Attendant | `housekeeping` | `/housekeeping` | Housekeeping only (phone-sized view) |
  | Musa Ibrahim (MI) | Restaurant Cashier | `restaurant` | `/pos` | Restaurant & bar till only |

- **Phases** (shown in the UI as labels): Phase 1 = reservations, front desk, billing, reports, audit. Phase 2 = housekeeping, POS, **inventory (preview, weeks 4–5)**. Phase 3 = **channel manager and events (previews, weeks 6–7)**.
- **What is real logic** (must work): availability and double-booking prevention, nightly pricing (base rate, weekend uplift, seasons, per-day overrides, stop-sell, minimum stay, promo codes), taxes, folio balances, check-out rules, room-status changes, void approvals with a manager PIN, guest duplicate detection, merging, blacklist, NDPA data export and erasure, role-based screen access editable at runtime, night audit, CSV/JSON exports, and an append-only audit trail of every action.
- **What is simulated** (messages or toasts only): Paystack payments, email, WhatsApp, key-card encoding, kitchen and bar printers, PDF (uses the browser's print), channel sync, purchase orders, event bookings.
- **Live sync between windows:** two windows of the same browser stay in sync through `localStorage` `storage` events (for example a "phone" window as Grace and a laptop window as Tunde).
- **"Today" is always real today:** seed data is generated relative to the current date, and the data reseeds automatically when the calendar day changes, so there are always arrivals and departures today.

---

## 2. Tech stack, config files and Next.js 16 specifics

### 2.1 `package.json` (verbatim)

```json
{
  "name": "hms-demo",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "clsx": "^2.1.1",
    "date-fns": "^4.4.0",
    "lucide-react": "^1.61.0",
    "next": "16.4.3",
    "react": "19.3.0",
    "react-dom": "19.3.0",
    "recharts": "^3.10.1",
    "zustand": "^5.0.16"
  },
  "devDependencies": {
    "@tailwindcss/turbopack": "^4",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "tailwindcss": "^4",
    "typescript": "^5"
  }
}
```

There is **no** ESLint, Prettier, PostCSS config, test framework or `.env`. The source still has a few `// eslint-disable-next-line @next/next/no-img-element` comments above raw `<img>` tags, and one `react-hooks/exhaustive-deps` disable in Settings; keep them. Code style: 2-space indent, single quotes and **no semicolons** in `lib/` and `components/` and most pages. The root files generated by create-next-app (`app/layout.tsx`, `app/page.tsx`, `app/(staff)/layout.tsx`, the two `[id]/page.tsx` wrappers, `next.config.ts`) use double quotes and semicolons. Path alias `@/*` maps to the project root.

### 2.2 `next.config.ts` (verbatim)

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
```

- `cacheComponents: true` enables Cache Components and Partial Prerendering. `partialPrefetching: true` must be set explicitly, otherwise Next 16.4 logs a warning.
- Tailwind CSS v4 runs through the `@tailwindcss/turbopack` loader declared in `turbopack.rules`. **Do not** add `postcss.config.*` or `tailwind.config.*`. All theme config lives in `app/globals.css` with `@theme`.
- `experimental.agentFeedback: true` makes `next dev` write and maintain an `AGENTS.md` block (see 2.5).

### 2.3 `tsconfig.json` (verbatim)

```json
{
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [
      {
        "name": "next"
      }
    ],
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts",
    "**/*.mts"
  ],
  "exclude": ["node_modules"]
}
```

### 2.4 Next.js 16 specifics you must respect

- **`LayoutProps<"/">`** is a globally generated type. The root layout signature is `export default function RootLayout({ children }: LayoutProps<"/">)`, with no import. It comes from `.next/types` and `next-env.d.ts`, which `next dev` and `next build` generate.
- **Dynamic routes under Cache Components:** `/folio/[id]` and `/guests/[id]` are server `page.tsx` files that render a **client** component wrapped in `<Suspense fallback={null}>`. The client component reads the id with `useParams()`. Without the Suspense boundary the build fails under `cacheComponents`. The build output shows these two routes as `◐ (Partial Prerender)`. All other routes are `○ (Static)`.
- Every interactive page is a client component (`'use client'` at the top), because all data comes from a browser store.
- `app/page.tsx` is a server component that calls `redirect("/login")` from `next/navigation`.
- `next build` in 16.4.3 may print a security-vulnerability upgrade notice and stop once. Re-running continues. That notice is about the Next version, not your code.

### 2.5 `AGENTS.md` (verbatim; `next dev` re-creates it because of `agentFeedback`)

```md
<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
```

### 2.6 `.gitignore`

Use the standard create-next-app `.gitignore`: `/node_modules`, `/.pnp`, `.pnp.*`, `.yarn/*` with the usual exceptions, `/coverage`, `/.next/`, `/out/`, `/build`, `.DS_Store`, `*.pem`, npm/yarn/pnpm debug logs, `.env*`, `.vercel`, `*.tsbuildinfo`, `next-env.d.ts`.

---

## 3. Folder and file structure

```
AGENTS.md
README.md                      (verbatim, see §21)
next.config.ts  package.json  tsconfig.json  .gitignore
public/
  file.svg globe.svg next.svg vercel.svg window.svg   (create-next-app leftovers, unused)
  rooms/                        (optional: std.jpg, dlx.jpg, exs.jpg; not shipped)
app/
  favicon.ico                   (default create-next-app favicon)
  globals.css
  layout.tsx                    root layout: fonts, metadata, <StoreGate>, <Toaster>
  page.tsx                      redirect("/login")
  login/page.tsx                role picker
  book/page.tsx                 guest-facing booking engine (no staff shell)
  (staff)/layout.tsx            wraps children in <StaffShell>
  (staff)/dashboard/page.tsx
  (staff)/front-desk/page.tsx
  (staff)/reservations/page.tsx
  (staff)/folio/[id]/page.tsx   <Suspense fallback={null}><FolioView/></Suspense>
  (staff)/guests/page.tsx
  (staff)/guests/[id]/page.tsx  <Suspense fallback={null}><GuestProfile/></Suspense>
  (staff)/housekeeping/page.tsx
  (staff)/pos/page.tsx
  (staff)/reports/page.tsx
  (staff)/rates/page.tsx
  (staff)/audit/page.tsx
  (staff)/settings/page.tsx
  (staff)/inventory/page.tsx    Phase 2 preview
  (staff)/channels/page.tsx     Phase 3 preview
  (staff)/events/page.tsx       Phase 3 preview
components/
  ui.tsx            cn, Button, Badge, Dot, Panel, PageHeader, Input, Select, Textarea, Field,
                    Tabs, Segmented, Avatar, EmptyState, KeyValue, Table, Th, Td, type Tone
  modal.tsx         Modal (centred dialog or right-side slide-over)
  toaster.tsx       toast stack
  store-gate.tsx    rehydration gate + cross-tab sync
  staff-shell.tsx   sidebar, topbar, mobile drawer, role guard, reset-demo modal
  status.tsx        RoomStateBadge, ResStatusBadge, SourceLabel, VipMark
  charts.tsx        SERIES, ChartLegend, RevenueChart, TrendChart, RankedBars (recharts)
  room-visual.tsx   room photo with SVG illustration fallback
  signature-pad.tsx canvas signature capture
  preview-banner.tsx
  new-reservation.tsx   NewReservationModal (+ walk-in mode)
  reservation-drawer.tsx
  check-in.tsx          CheckInModal (3-step)
  folio-view.tsx        FolioView + add charge / payment / void / invoice / check-out modals
  guest-profile.tsx     GuestProfile + edit / blacklist / merge / erase modals
lib/
  types.ts config.ts dates.ts format.ts pricing.ts rates.ts availability.ts rooms.ts
  guests.ts csv.ts seed.ts store.ts hooks.ts
```

---

## 4. Design system

### 4.1 Character

Quiet, editorial, hospitality-grade. Warm off-white canvas, deep lagoon-green brand colour, brass accents, serif for the hotel name and the guest site's headings, compact 13px UI text, hairline borders, almost no shadows (only on modals, toasts and tooltips). Light mode only (`color-scheme: light`). Numbers use tabular figures (`.num`).

### 4.2 `app/globals.css` (verbatim)

```css
@import "tailwindcss";

@theme {
  --color-canvas: #f4f3ef;
  --color-surface: #ffffff;
  --color-sunken: #f9f8f5;
  --color-line: #e5e2da;
  --color-line-strong: #d3cec3;
  --color-ink: #1b1a17;
  --color-ink-2: #55524a;
  --color-ink-3: #8a867b;

  --color-brand: #1e4a41;
  --color-brand-hover: #163a33;
  --color-brand-soft: #e7efec;
  --color-brand-line: #c4d6d0;
  --color-brass: #9c7337;
  --color-brass-soft: #f5eee3;

  --color-ok: #2b7a4b;
  --color-ok-soft: #e7f3eb;
  --color-warn: #8f5a00;
  --color-warn-soft: #fbf0d9;
  --color-danger: #b42318;
  --color-danger-soft: #fdecea;
  --color-info: #1f5ea8;
  --color-info-soft: #e8eff9;

  /* Chart series — validated categorical slots 1–3 (light surface). */
  --color-series-1: #2a78d6;
  --color-series-2: #eb6834;
  --color-series-3: #1baf7a;

  --radius-card: 10px;
}

@theme inline {
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
  --font-serif: var(--font-newsreader);
}

html {
  color-scheme: light;
}

body {
  background: var(--color-canvas);
  color: var(--color-ink);
  font-family: var(--font-sans), ui-sans-serif, system-ui, sans-serif;
  font-feature-settings: "ss01", "cv11";
}

.num {
  font-variant-numeric: tabular-nums;
}

/* Thin, quiet scrollbars for the calendar and tables. */
.scroll-thin {
  scrollbar-width: thin;
  scrollbar-color: var(--color-line-strong) transparent;
}

/* Hatched fill for out-of-order blocks on the calendar. */
.hatch {
  background-image: repeating-linear-gradient(
    135deg,
    var(--color-line) 0 6px,
    transparent 6px 12px
  );
}

@keyframes toast-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
}
.animate-toast { animation: toast-in 160ms ease-out; }

@keyframes flash-danger {
  0%, 100% { background-color: transparent; }
  30% { background-color: var(--color-danger-soft); }
}
.animate-flash { animation: flash-danger 900ms ease-in-out 2; }

@keyframes pulse-soft {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
.animate-pulse-soft { animation: pulse-soft 1.6s ease-in-out infinite; }

@media print {
  body * { visibility: hidden; }
  .print-area, .print-area * { visibility: visible; }
  .print-area { position: absolute; inset: 0; padding: 24px; border: 0 !important; box-shadow: none !important; }
  .no-print { display: none !important; }
}
```

Tailwind v4 turns every `--color-*` token into utilities (`bg-brand`, `text-ink-3`, `border-line`, `bg-brass-soft`, `text-ok` and so on) and `--radius-card` into `rounded-card`. Custom utilities used throughout: `.num`, `.scroll-thin`, `.hatch`, `.animate-toast`, `.animate-flash`, `.animate-pulse-soft`, `.print-area`, `.no-print`. Extra one-off colours used inline: `#efede8` (neutral chip background), `#c98a12` (warn dot and bar), `#e9d9b8` / `#efe7d8` / `#f1eadc` (cream text on brand green), `#9a1d14` (danger hover), `#8a1f16` (danger body text), `#6d5126` (brass body text), `#2b4f7a` (info body text), `#faf8f4` / `#e8e2d6` / `#efeae0` (booking-site background and borders), `#e9e6df` (checked-out bar), `#fbeee9` / `#a2391b` ("Only N left" pill), `#e7f4e4` / `#1f2a1d` (WhatsApp bubble), `#1f4f9e` (Booking.com label), `#7a5a00` (Expedia label).

### 4.3 Fonts (`app/layout.tsx`)

Load with `next/font/google`:
- `Geist` → CSS variable `--font-geist-sans`, subsets `["latin"]`
- `Geist_Mono` → `--font-geist-mono`, subsets `["latin"]`
- `Newsreader` → `--font-newsreader`, subsets `["latin"]`, `style: ["normal", "italic"]`

Put all three `.variable` classes plus `h-full antialiased` on `<html lang="en">`. `<body className="min-h-full flex flex-col text-sm">`. Use the serif (`font-serif`) for the hotel name everywhere, the logo monogram (italic), the booking-site headings, the login hero, invoice letterhead and the "Thank you for staying with us." line.

### 4.4 Typography and spacing conventions

- Page title (`PageHeader`): `text-[22px] font-semibold tracking-[-0.01em]`, description `text-[13px] text-ink-2 mt-1`, wrapper `mb-5 flex flex-wrap items-end justify-between gap-3`.
- Body UI text `text-[13px]`; secondary `text-xs text-ink-3`; small uppercase section labels `text-[11px] font-semibold tracking-wide text-ink-3 uppercase`; sidebar group labels `text-[10.5px] font-semibold tracking-[0.08em] uppercase`.
- KPI values: `text-[24px]` to `text-[26px] leading-none font-semibold tracking-tight`. Summary-strip values `text-xl font-semibold`.
- Cards: `rounded-card border border-line bg-surface`. Inner padding is usually `px-4 py-3`.
- Main content padding: `px-4 py-5 sm:px-6 lg:px-8 lg:py-7`.
- Summary strips use the "gap-px on a line-coloured background" technique: `grid gap-px overflow-hidden rounded-card border border-line bg-line` with `bg-surface` cells.

### 4.5 Primitives (`components/ui.tsx`)

`cn = (...v) => clsx(v)`. clsx does not resolve class conflicts, which is why controls detect a caller-supplied width or height (below).

**Button** (`forwardRef`, default `type="button"`, default `variant="secondary"`, `size="md"`):
- base: `inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50`
- variants: `primary` = `bg-brand text-white hover:bg-brand-hover`. `secondary` = `border border-line-strong bg-surface text-ink hover:bg-sunken`. `ghost` = `text-ink-2 hover:bg-black/[0.04] hover:text-ink`. `danger` = `bg-danger text-white hover:bg-[#9a1d14]`. `subtle` = `bg-brand-soft text-brand hover:bg-brand-line/60`.
- sizes: `sm` = `h-7 px-2.5 text-xs`. `md` = `h-8.5 px-3 text-[13px]`. `lg` = `h-11 px-5 text-sm`.

**Badge** `{tone='neutral', dot?, className?}`: `inline-flex h-5 items-center gap-1.5 rounded px-1.5 text-[11.5px] font-medium whitespace-nowrap` plus the tone classes. Tones (`export type Tone`): `neutral` (`bg-[#efede8] text-ink-2`), `brand`, `ok`, `warn`, `danger`, `info`, `brass` (each `bg-X-soft text-X`). With `dot`, it shows a `size-1.5 rounded-full` dot in the tone colour (warn dot `bg-[#c98a12]`, neutral dot `bg-ink-3`). **Dot** `{tone}` is a standalone `size-2` dot.

**Panel** `{title?, subtitle?, actions?, className?, bodyClassName?}`: a `<section>` card. The header renders only if `title` or `actions` is set: `flex items-center justify-between gap-3 border-b border-line px-4 py-3`, title `h2 text-[13px] font-semibold`, subtitle `text-xs text-ink-3 mt-0.5`.

**PageHeader** `{title, description?, actions?}`: see 4.4. Actions wrap in `flex flex-wrap items-center gap-2`.

**Input / Select / Textarea** (`forwardRef`): `rounded-md border border-line-strong bg-surface px-2.5 text-[13px] text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 disabled:bg-sunken disabled:text-ink-3`. They are `w-full` **unless** the className contains a `w-…` class (regex `/(^|\s)w-/`). Input is `h-8.5` unless the className contains `h-…`. Select is always `h-8.5 pr-7`. Textarea adds `py-2`.

**Field** `{label, hint?, error?, className?}`: a `<label class="block">` with a `mb-1 text-xs font-medium text-ink-2` label span, children, then either an error (`mt-1 text-xs text-danger`) or a hint (`mt-1 text-xs text-ink-3`). Error wins over hint. An empty-string label still renders the span (used in split-payment rows).

**Tabs<T>** `{value, onChange, items: {value,label,count?}[], className?}`: `role="tablist"` row `flex gap-1 border-b border-line`. Each tab is `role="tab" aria-selected`, `-mb-px border-b-2 px-3 py-2 text-[13px] font-medium`, active `border-brand text-ink`, inactive `border-transparent text-ink-3 hover:text-ink-2`. The optional count chip is `num rounded px-1.5 text-[11px]`, `bg-brand-soft text-brand` when active, else `bg-[#efede8] text-ink-3`.

**Segmented<T>** `{value, onChange, items}`: `inline-flex rounded-md border border-line-strong bg-surface p-0.5`. Buttons are `h-7 rounded px-2.5 text-xs font-medium`, active `bg-brand text-white`.

**Avatar** `{initials, size='md', tone='brand'}`: sizes `sm` (`size-6 text-[10px]`), `md` (`size-8 text-xs`), `lg` (`size-10 text-sm`). Tones brand, neutral, brass. Round, `font-semibold`.

**EmptyState** `{title, body?, action?}`: centred `px-6 py-10`, title `text-[13px] font-medium`, body `max-w-sm text-xs text-ink-3`, action in `mt-4`.

**KeyValue** `{label, children, className?}`: `flex items-baseline justify-between gap-4 py-1.5 text-[13px]`, `<dt class="text-ink-3">` and `<dd class="text-right text-ink">`.

**Table / Th / Td**: Table wraps `<table class="w-full border-collapse text-[13px]">` in `scroll-thin overflow-x-auto`. `Th {align='left'}`: `border-b border-line bg-sunken px-4 py-2 text-[11.5px] font-medium tracking-wide whitespace-nowrap text-ink-3 uppercase`. `Td {align, colSpan}`: `border-b border-line px-4 py-2.5 align-middle`. `align="right"` also adds `num text-right`.

### 4.6 Icons

`lucide-react` everywhere, usually `size-3.5` or `size-4`. The icon for each screen and action is named in the screen sections.

---

## 5. Data model: `lib/types.ts` (verbatim)

```ts
export type Role = 'manager' | 'frontdesk' | 'housekeeping' | 'restaurant'

export interface StaffUser {
  id: string
  name: string
  title: string
  role: Role
  initials: string
}

export type RoomTypeId = 'STD' | 'DLX' | 'EXS'

export interface RoomType {
  id: RoomTypeId
  name: string
  rate: number
  capacity: number
  bed: string
  size: number
  view: string
  amenities: string[]
  description: string
}

/** Housekeeping status. Occupancy is derived from reservations, never stored on the room. */
export type HkStatus = 'clean' | 'dirty' | 'inspected' | 'ooo'

export interface Room {
  id: string
  number: string
  typeId: RoomTypeId
  floor: number
  hk: HkStatus
  oooReason?: string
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
}

export type ResStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled'
export type Source = 'Website' | 'Phone' | 'Walk-in' | 'Booking.com' | 'Expedia' | 'Corporate'
export type RatePlan = 'Room only' | 'Bed & breakfast' | 'Corporate'

export interface Reservation {
  id: string
  code: string
  guestId: string
  typeId: RoomTypeId
  roomId: string | null
  checkIn: string
  checkOut: string
  adults: number
  children: number
  status: ResStatus
  source: Source
  ratePlan: RatePlan
  /** Net nightly rate, before service charge and VAT. */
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
}

export type Dept =
  | 'Room'
  | 'Restaurant'
  | 'Bar'
  | 'Room service'
  | 'Laundry'
  | 'Minibar'
  | 'Transport'
  | 'Cancellation'
  | 'Other'

export interface Charge {
  id: string
  resId: string
  date: string
  time: string
  dept: Dept
  desc: string
  /** Net amount; service charge and VAT are applied at folio level. */
  amount: number
  by: string
  ref?: string
  void?: { reason: string; by: string; approvedBy: string; at: string }
}

export type PayMethod = 'Cash' | 'Card' | 'Bank transfer' | 'Mobile money' | 'Paystack' | 'City ledger'

export interface Payment {
  id: string
  resId: string
  time: string
  method: PayMethod
  amount: number
  ref?: string
  by: string
}

export type TaskType = 'Departure clean' | 'Stay-over' | 'Inspection'
export type TaskStatus = 'todo' | 'in_progress' | 'done'

export interface Task {
  id: string
  roomId: string
  type: TaskType
  assignee: string
  status: TaskStatus
  createdAt: string
  startedAt?: string
  doneAt?: string
  note?: string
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
  | 'Settings'
  | 'System'

export interface AuditEntry {
  id: string
  at: string
  userId: string
  module: Module
  action: string
  detail: string
  ref?: string
}

export interface HistoryDay {
  date: string
  roomsSold: number
  roomRevenue: number
  fnbRevenue: number
  otherRevenue: number
  bySource: Record<Source, number>
}

export type Outlet = 'Restaurant' | 'Bar' | 'Room service'

export interface MenuItem {
  id: string
  name: string
  category: string
  station: 'Kitchen' | 'Bar'
  price: number
}

export interface TicketLine {
  itemId: string
  name: string
  qty: number
  price: number
}

export interface PosTicket {
  id: string
  number: number
  outlet: Outlet
  table?: string
  lines: TicketLine[]
  net: number
  settlement: 'Room' | PayMethod
  resId?: string
  at: string
  by: string
}

export interface Season {
  id: string
  name: string
  start: string
  end: string
  /** Fractional adjustment, e.g. 0.15 = +15%. */
  adjust: number
}

/** Per room type, per date restrictions and overrides. */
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

export interface StockAlert {
  item: string
  store: string
  onHand: number
  par: number
  unit: string
}
```

Key invariants:
- **Occupancy is never stored on a room.** It is derived: a room is occupied when a reservation with `status === 'checked_in'` has that `roomId`. `Room.hk` is the housekeeping status only (`clean | dirty | inspected | ooo`).
- A reservation "holds" a room only while `confirmed` or `checked_in`.
- `Reservation.rate` is the **net average nightly rate** (after rate plan and promo, before taxes) and is what room-night charges post.
- `postedNights` lists the business dates whose room charge is already posted.
- `Charge.amount` is net. Voided charges stay in the ledger with a `void` object and are excluded from totals.

---

## 6. Client configuration: `lib/config.ts` (verbatim)

Everything client-specific lives here. The values are placeholders for a real Lagos hotel.

```ts
import type { MenuItem, Role, RoomType, Source, StaffUser, StockAlert } from './types'

/**
 * Everything client-specific lives here. Swap the name, contact details and
 * rates for the client's real ones before the demo.
 */
export const HOTEL = {
  name: 'Serena Hotel and Suites',
  shortName: 'Serena',
  // Placeholders below: replace with the hotel's real location and contact details.
  tagline: 'Victoria Island, Lagos',
  address: '14 Ozumba Mbadiwe Avenue, Victoria Island, Lagos',
  phone: '+234 802 555 0147',
  email: 'reservations@serenahotelandsuites.ng',
  website: 'serenahotelandsuites.ng',
  tin: '21874563-0001',
  rcNumber: 'RC 1482297',
  codePrefix: 'SH',
  serviceRate: 0.1,
  vatRate: 0.075,
  checkInTime: '14:00',
  checkOutTime: '12:00',
  /** Manager PIN used to approve voids and discounts in the demo. */
  managerPin: '2580',
  bank: { name: 'Zenith Bank', account: '1014 882 731', accountName: 'Serena Hotel and Suites Ltd' },
}

export const ROOM_TYPES: RoomType[] = [
  {
    id: 'STD',
    name: 'Standard Room',
    rate: 35000,
    capacity: 2,
    bed: 'Queen bed',
    size: 22,
    view: 'City view',
    amenities: ['Air conditioning', 'Wi-Fi', '43" smart TV', 'Work desk', 'Rain shower'],
    description: 'A quiet, well-planned room for short business stays, with a queen bed and a proper desk.',
  },
  {
    id: 'DLX',
    name: 'Deluxe King',
    rate: 50000,
    capacity: 3,
    bed: 'King bed',
    size: 30,
    view: 'Partial lagoon view',
    amenities: ['Air conditioning', 'Wi-Fi', '50" smart TV', 'Minibar', 'Bathtub', 'Nespresso machine'],
    description: 'More space and a king bed, with partial views across the lagoon from the upper floors.',
  },
  {
    id: 'EXS',
    name: 'Executive Suite',
    rate: 85000,
    capacity: 3,
    bed: 'King bed + lounge',
    size: 48,
    view: 'Lagoon view',
    amenities: ['Separate lounge', 'Lagoon view', 'Minibar', 'Bathtub', 'Executive lounge access', 'Late check-out'],
    description: 'A separate lounge and bedroom on the top floor, with lounge access and guaranteed late check-out.',
  },
]

export const RATE_PLANS = {
  'Room only': { label: 'Room only', adjust: (rate: number) => rate },
  'Bed & breakfast': { label: 'Bed & breakfast', adjust: (rate: number) => rate + 8000 },
  Corporate: { label: 'Corporate', adjust: (rate: number) => Math.round(rate * 0.85) },
} as const

export const SOURCES: Source[] = ['Website', 'Phone', 'Walk-in', 'Booking.com', 'Expedia', 'Corporate']

export const USERS: StaffUser[] = [
  { id: 'u-gm', name: 'Adaeze Okafor', title: 'General Manager', role: 'manager', initials: 'AO' },
  { id: 'u-fd', name: 'Tunde Bakare', title: 'Front Office Agent', role: 'frontdesk', initials: 'TB' },
  { id: 'u-hk', name: 'Grace Eze', title: 'Room Attendant', role: 'housekeeping', initials: 'GE' },
  { id: 'u-pos', name: 'Musa Ibrahim', title: 'Restaurant Cashier', role: 'restaurant', initials: 'MI' },
]

/** Housekeeping staff who receive tasks but don't sign in to the demo. */
export const ATTENDANTS = [
  { id: 'u-hk', name: 'Grace Eze' },
  { id: 'hk-2', name: 'Blessing Udo' },
  { id: 'hk-3', name: 'Chinedu Obi' },
  { id: 'hk-sup', name: 'Joy Akpan (Supervisor)' },
]

export const SYSTEM_ACTORS: Record<string, string> = {
  system: 'System · Night audit',
  web: 'Booking engine',
}

export function actorName(id: string) {
  return (
    USERS.find((u) => u.id === id)?.name ??
    ATTENDANTS.find((a) => a.id === id)?.name ??
    SYSTEM_ACTORS[id] ??
    id
  )
}

export const ROLE_LABEL: Record<Role, string> = {
  manager: 'Management',
  frontdesk: 'Front office',
  housekeeping: 'Housekeeping',
  restaurant: 'Restaurant & bar',
}

export const ROLE_HOME: Record<Role, string> = {
  manager: '/dashboard',
  frontdesk: '/front-desk',
  housekeeping: '/housekeeping',
  restaurant: '/pos',
}

/** Default screen access per role. Editable at runtime in Settings → Roles & permissions. */
export const ROUTE_ACCESS: Record<string, Role[]> = {
  '/dashboard': ['manager', 'frontdesk'],
  '/front-desk': ['manager', 'frontdesk'],
  '/folio': ['manager', 'frontdesk'],
  '/reservations': ['manager', 'frontdesk'],
  '/guests': ['manager', 'frontdesk'],
  '/housekeeping': ['manager', 'frontdesk', 'housekeeping'],
  '/pos': ['manager', 'restaurant'],
  '/reports': ['manager'],
  '/rates': ['manager'],
  '/audit': ['manager'],
  '/settings': ['manager'],
  '/inventory': ['manager'],
  '/channels': ['manager'],
  '/events': ['manager'],
}

export const SCREEN_LABELS: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/front-desk': 'Front desk',
  '/folio': 'Guest bills (folios)',
  '/reservations': 'Reservations calendar',
  '/guests': 'Guest profiles',
  '/housekeeping': 'Housekeeping',
  '/pos': 'Restaurant & bar till',
  '/reports': 'Reports',
  '/rates': 'Rooms & rates',
  '/audit': 'Audit log',
  '/settings': 'Settings',
  '/inventory': 'Inventory (Phase 2)',
  '/channels': 'Channel manager (Phase 3)',
  '/events': 'Events & banquets (Phase 3)',
}

export type HotelSettings = Pick<
  typeof HOTEL,
  'name' | 'shortName' | 'tagline' | 'address' | 'phone' | 'email' | 'website' | 'tin' | 'rcNumber' | 'checkInTime' | 'checkOutTime' | 'managerPin'
>

/** Pristine copy used to restore HOTEL when settings are reset. */
export const HOTEL_DEFAULTS = structuredClone(HOTEL)

export const MENU: MenuItem[] = [
  { id: 'm1', name: 'Jollof rice & grilled chicken', category: 'Mains', station: 'Kitchen', price: 6500 },
  { id: 'm2', name: 'Fried rice & turkey', category: 'Mains', station: 'Kitchen', price: 7500 },
  { id: 'm3', name: 'Pounded yam & egusi', category: 'Mains', station: 'Kitchen', price: 8000 },
  { id: 'm4', name: 'Grilled croaker fish & chips', category: 'Mains', station: 'Kitchen', price: 14500 },
  { id: 'm5', name: 'Beef burger & fries', category: 'Mains', station: 'Kitchen', price: 8500 },
  { id: 'm6', name: 'Club sandwich', category: 'Light bites', station: 'Kitchen', price: 7000 },
  { id: 'm7', name: 'Peppered snail', category: 'Light bites', station: 'Kitchen', price: 6000 },
  { id: 'm8', name: 'Chicken suya platter', category: 'Light bites', station: 'Kitchen', price: 5500 },
  { id: 'm9', name: 'Goat meat pepper soup', category: 'Soups', station: 'Kitchen', price: 5000 },
  { id: 'm10', name: 'Catfish pepper soup', category: 'Soups', station: 'Kitchen', price: 6500 },
  { id: 'm11', name: 'Star lager 60cl', category: 'Beer', station: 'Bar', price: 1800 },
  { id: 'm12', name: 'Heineken 60cl', category: 'Beer', station: 'Bar', price: 2200 },
  { id: 'm13', name: 'Guinness stout', category: 'Beer', station: 'Bar', price: 2000 },
  { id: 'm14', name: 'Chapman', category: 'Soft drinks', station: 'Bar', price: 3000 },
  { id: 'm15', name: 'Coke / Fanta / Sprite', category: 'Soft drinks', station: 'Bar', price: 1000 },
  { id: 'm16', name: 'Bottled water 75cl', category: 'Soft drinks', station: 'Bar', price: 600 },
  { id: 'm17', name: 'Fresh orange juice', category: 'Soft drinks', station: 'Bar', price: 2500 },
  { id: 'm18', name: 'Hennessy VS (shot)', category: 'Spirits', station: 'Bar', price: 4500 },
  { id: 'm19', name: 'Glass of house red', category: 'Spirits', station: 'Bar', price: 4000 },
]

export const STOCK_ALERTS: StockAlert[] = [
  { item: 'Star lager 60cl', store: 'Bar store', onHand: 14, par: 48, unit: 'bottles' },
  { item: 'Guest toiletry kits', store: 'Housekeeping store', onHand: 22, par: 60, unit: 'kits' },
  { item: 'Basmati rice', store: 'Kitchen store', onHand: 2, par: 6, unit: 'bags (25kg)' },
]
```

Notes:
- `HOTEL` is a **mutable singleton**. Property settings saved in the app are applied by `Object.assign(HOTEL, structuredClone(HOTEL_DEFAULTS), settings)`, so every screen that reads `HOTEL.*` picks them up on its next render (see §9.3).
- `ROOM_TYPES[].rate` is the *seed* base rate. The live base rates are `state.baseRates` and are editable.
- `RATE_PLANS[plan].adjust(rate)`: Room only = rate. Bed & breakfast = rate + ₦8,000. Corporate = `Math.round(rate × 0.85)`.
- `actorName(id)` resolves user ids, attendant ids and the system actors `system` ("System · Night audit") and `web` ("Booking engine"). Unknown ids fall back to the raw id.

---

## 7. Pure domain logic (verbatim)

### 7.1 `lib/dates.ts`

Dates compare lexicographically as `YYYY-MM-DD`. **Weekend means Friday and Saturday nights.**

```ts
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'

/** Dates are stored as YYYY-MM-DD strings so they compare lexicographically. */
export const todayISO = () => format(new Date(), 'yyyy-MM-dd')

export const shift = (iso: string, days: number) => format(addDays(parseISO(iso), days), 'yyyy-MM-dd')

export const nightsBetween = (checkIn: string, checkOut: string) =>
  differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn))

export const dateRange = (start: string, count: number) =>
  Array.from({ length: count }, (_, i) => shift(start, i))

export const fmtDate = (iso: string, pattern = 'd MMM') => format(parseISO(iso), pattern)

export const fmtTime = (isoDateTime: string) => format(parseISO(isoDateTime), 'HH:mm')

export const fmtDateTime = (isoDateTime: string) => format(parseISO(isoDateTime), 'd MMM, HH:mm')

export const isWeekend = (iso: string) => {
  const day = parseISO(iso).getDay()
  return day === 5 || day === 6
}
```

### 7.2 `lib/format.ts`

`naira(-1500)` → `−₦1,500` (true minus sign U+2212). `nairaCompact`: ≥ 1M → `₦1.23M` (1 decimal at ≥ 10M, trailing zeros stripped); ≥ 1K → `₦35K`.

```ts
const nairaFmt = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 })

export function naira(amount: number) {
  const sign = amount < 0 ? '−' : ''
  return `${sign}₦${nairaFmt.format(Math.abs(Math.round(amount)))}`
}

export function nairaCompact(amount: number) {
  const abs = Math.abs(amount)
  if (abs >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, '')}M`
  if (abs >= 1_000) return `₦${Math.round(amount / 1_000)}K`
  return naira(amount)
}

export const pct = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`

export const plural = (n: number, word: string, pluralWord = `${word}s`) => `${n} ${n === 1 ? word : pluralWord}`
```

### 7.3 `lib/pricing.ts`: taxes and folio totals

Service = `round(net × 10%)`. VAT = `round((net + service) × 7.5%)`. Example: net ₦100,000 → service ₦10,000 → VAT ₦8,250 → total ₦118,250.

```ts
import { HOTEL, RATE_PLANS } from './config'
import type { Charge, Payment, RatePlan, RoomType } from './types'

export interface TaxBreakdown {
  net: number
  service: number
  vat: number
  total: number
}

/** Service charge is applied to the net amount, then VAT to net + service. */
export function withTaxes(net: number): TaxBreakdown {
  const service = Math.round(net * HOTEL.serviceRate)
  const vat = Math.round((net + service) * HOTEL.vatRate)
  return { net, service, vat, total: net + service + vat }
}

export function nightlyRate(type: RoomType, plan: RatePlan) {
  return RATE_PLANS[plan].adjust(type.rate)
}

export function stayQuote(rate: number, nights: number, extras = 0) {
  return { rate, nights, roomNet: rate * nights, extras, ...withTaxes(rate * nights + extras) }
}

export function folioTotals(charges: Charge[], payments: Payment[]) {
  const active = charges.filter((c) => !c.void)
  const taxes = withTaxes(active.reduce((sum, c) => sum + c.amount, 0))
  const paid = payments.reduce((sum, p) => sum + p.amount, 0)
  return { ...taxes, paid, balance: taxes.total - paid }
}
```

### 7.4 `lib/rates.ts`: the rate book

Nightly room-only price = per-day override price **if set**, else `roundTo500(base × (1 + weekendUplift if Fri/Sat) × (1 + season.adjust))`. The first matching season wins. The plan adjustment is applied after the nightly price; a promo discount is applied to the stay's gross. Restrictions: `stopSell` per type/date ("closed"), and `minStay` taken from the **arrival night only**.

```ts
import { RATE_PLANS } from './config'
import { dateRange, isWeekend, nightsBetween } from './dates'
import type { DayRule, Promo, RatePlan, RoomTypeId, Season } from './types'

export interface RateBook {
  baseRates: Record<RoomTypeId, number>
  weekendUplift: number
  seasons: Season[]
  dayRules: Record<string, DayRule>
}

export const ruleKey = (typeId: RoomTypeId, date: string) => `${typeId}|${date}`

export const seasonFor = (seasons: Season[], date: string) => seasons.find((s) => s.start <= date && s.end >= date)

const roundTo500 = (n: number) => Math.round(n / 500) * 500

/** Room-only price for one night, with how it was derived. */
export function priceFor(book: RateBook, typeId: RoomTypeId, date: string) {
  const rule = book.dayRules[ruleKey(typeId, date)]
  const season = seasonFor(book.seasons, date)
  const weekend = isWeekend(date)
  const derived = roundTo500(book.baseRates[typeId] * (1 + (weekend ? book.weekendUplift : 0)) * (1 + (season?.adjust ?? 0)))
  return {
    price: rule?.price ?? derived,
    derived,
    override: rule?.price !== undefined,
    season,
    weekend,
    stopSell: !!rule?.stopSell,
    minStay: rule?.minStay ?? 1,
  }
}

/** Prices every night of a stay for a rate plan, and checks restrictions. */
export function quoteStay(book: RateBook, typeId: RoomTypeId, checkIn: string, checkOut: string, plan: RatePlan, promo?: Promo) {
  const count = Math.max(nightsBetween(checkIn, checkOut), 0)
  const nights = dateRange(checkIn, count).map((date) => {
    const p = priceFor(book, typeId, date)
    return { date, ...p, planPrice: RATE_PLANS[plan].adjust(p.price) }
  })
  const gross = nights.reduce((s, n) => s + n.planPrice, 0)
  const discount = promo ? Math.round((gross * promo.percent) / 100) : 0
  const net = gross - discount
  const closed = nights.filter((n) => n.stopSell).map((n) => n.date)
  const minStay = nights[0]?.minStay ?? 1
  return {
    nights,
    count,
    gross,
    discount,
    net,
    /** Average nightly rate stored on the reservation. */
    average: count ? Math.round(net / count) : 0,
    closed,
    minStay,
    minStayViolated: count > 0 && count < minStay,
  }
}

export function promoValid(promo: Promo | undefined, today: string) {
  return !!promo && promo.active && promo.validUntil >= today
}
```

### 7.5 `lib/availability.ts`: double-booking prevention

```ts
import { dateRange, nightsBetween } from './dates'
import type { Reservation, Room, RoomTypeId } from './types'

const HOLDS_ROOM: Reservation['status'][] = ['confirmed', 'checked_in']

/** Two stays clash when each starts before the other ends. Check-out day is free for a new arrival. */
export const overlaps = (aIn: string, aOut: string, bIn: string, bOut: string) => aIn < bOut && aOut > bIn

export function findConflict(
  reservations: Reservation[],
  roomId: string,
  checkIn: string,
  checkOut: string,
  ignoreId?: string,
) {
  return reservations.find(
    (r) =>
      r.id !== ignoreId &&
      r.roomId === roomId &&
      HOLDS_ROOM.includes(r.status) &&
      overlaps(checkIn, checkOut, r.checkIn, r.checkOut),
  )
}

/** Specific rooms that are free for the whole stay (not out of order, no clashing booking). */
export function freeRooms(
  rooms: Room[],
  reservations: Reservation[],
  checkIn: string,
  checkOut: string,
  typeId?: RoomTypeId,
  ignoreId?: string,
) {
  return rooms.filter(
    (room) =>
      (!typeId || room.typeId === typeId) &&
      room.hk !== 'ooo' &&
      !findConflict(reservations, room.id, checkIn, checkOut, ignoreId),
  )
}

/**
 * Sellable inventory for a room type: for each night, sellable rooms minus every
 * booking of that type (assigned or not). The stay is limited by its tightest night.
 */
export function typeAvailability(
  rooms: Room[],
  reservations: Reservation[],
  typeId: RoomTypeId,
  checkIn: string,
  checkOut: string,
) {
  const sellable = rooms.filter((r) => r.typeId === typeId && r.hk !== 'ooo').length
  const nights = dateRange(checkIn, Math.max(1, nightsBetween(checkIn, checkOut)))
  return Math.min(
    ...nights.map(
      (night) =>
        sellable -
        reservations.filter(
          (r) => r.typeId === typeId && HOLDS_ROOM.includes(r.status) && r.checkIn <= night && r.checkOut > night,
        ).length,
    ),
  )
}

/** Rooms occupied on a given night (any type), including stays that have since checked out. */
export function occupiedOn(reservations: Reservation[], night: string) {
  return reservations.filter((r) => r.status !== 'cancelled' && r.checkIn <= night && r.checkOut > night).length
}
```

### 7.6 `lib/rooms.ts`: derived room state

Room state priority: `ooo` → occupied (`occupied_dirty` if hk dirty) → `vacant_dirty` → `inspected` → `vacant_clean`. A room is "ready" when hk is `clean` or `inspected`.

```ts
import type { Reservation, Room } from './types'
import type { Tone } from '@/components/ui'

export type RoomState = 'vacant_clean' | 'inspected' | 'vacant_dirty' | 'occupied' | 'occupied_dirty' | 'ooo'

export const ROOM_STATE_META: Record<RoomState, { label: string; short: string; tone: Tone }> = {
  vacant_clean: { label: 'Vacant · Clean', short: 'Clean', tone: 'ok' },
  inspected: { label: 'Vacant · Inspected', short: 'Inspected', tone: 'brand' },
  vacant_dirty: { label: 'Vacant · Dirty', short: 'Dirty', tone: 'warn' },
  occupied: { label: 'Occupied', short: 'Occupied', tone: 'info' },
  occupied_dirty: { label: 'Occupied · Service due', short: 'Service due', tone: 'info' },
  ooo: { label: 'Out of order', short: 'Out of order', tone: 'danger' },
}

export function roomState(room: Room, occupant: Reservation | undefined): RoomState {
  if (room.hk === 'ooo') return 'ooo'
  if (occupant) return room.hk === 'dirty' ? 'occupied_dirty' : 'occupied'
  if (room.hk === 'dirty') return 'vacant_dirty'
  if (room.hk === 'inspected') return 'inspected'
  return 'vacant_clean'
}

/** Map of roomId → in-house reservation. */
export function occupants(reservations: Reservation[]) {
  const map = new Map<string, Reservation>()
  for (const r of reservations) if (r.status === 'checked_in' && r.roomId) map.set(r.roomId, r)
  return map
}

export const isReady = (room: Room) => room.hk === 'clean' || room.hk === 'inspected'
```

### 7.7 `lib/guests.ts`: duplicates and lifetime stats

Duplicates: two non-anonymised profiles with the same last 10 phone digits (only when there are exactly 10 digits to compare) **or** the same lower-cased full name. Stats: stays = imported `guest.stays` + checked-out bookings. Nights and spend cover non-cancelled, non-confirmed bookings (spend = folio total including taxes).

```ts
import { nightsBetween } from './dates'
import { folioTotals } from './pricing'
import type { Charge, Guest, Payment, Reservation, Source } from './types'

const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10)
const nameKey = (g: Guest) => `${g.firstName} ${g.lastName}`.trim().toLowerCase()

/** Profiles that share a phone number or an exact full name. */
export function findDuplicates(guests: Guest[]) {
  const map = new Map<string, string[]>()
  const live = guests.filter((g) => !g.anonymised)
  for (const a of live)
    for (const b of live) {
      if (a.id === b.id) continue
      const samePhone = phoneKey(a.phone).length === 10 && phoneKey(a.phone) === phoneKey(b.phone)
      if (samePhone || nameKey(a) === nameKey(b)) map.set(a.id, [...(map.get(a.id) ?? []), b.id])
    }
  return map
}

export interface GuestStats {
  stays: number
  nights: number
  spend: number
  lastStay?: string
  upcoming?: Reservation
  inHouse?: Reservation
  topSource?: Source
}

/** Lifetime figures: imported stays plus everything recorded in this system. */
export function guestStats(guest: Guest, reservations: Reservation[], charges: Charge[], payments: Payment[]): GuestStats {
  const own = reservations.filter((r) => r.guestId === guest.id && r.status !== 'cancelled')
  const completed = own.filter((r) => r.status === 'checked_out')
  const spend = own
    .filter((r) => r.status !== 'confirmed')
    .reduce((sum, r) => sum + folioTotals(charges.filter((c) => c.resId === r.id), payments.filter((p) => p.resId === r.id)).total, 0)
  const sources = new Map<Source, number>()
  for (const r of own) sources.set(r.source, (sources.get(r.source) ?? 0) + 1)
  return {
    stays: guest.stays + completed.length,
    nights: own.filter((r) => r.status !== 'confirmed').reduce((s, r) => s + nightsBetween(r.checkIn, r.checkOut), 0),
    spend,
    lastStay: completed.map((r) => r.checkOut).sort().at(-1),
    upcoming: own.filter((r) => r.status === 'confirmed').sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0],
    inHouse: own.find((r) => r.status === 'checked_in'),
    topSource: [...sources.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
  }
}
```

### 7.8 `lib/csv.ts`: browser downloads

CSV is prefixed with a UTF-8 BOM (`﻿`, written as the literal invisible character in the source) so Excel opens naira signs correctly.

```ts
/** Builds a CSV file in the browser and triggers a download. */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [header, ...rows].map((r) => r.map(escape).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** Downloads any value as a pretty-printed JSON file. */
export function downloadJson(filename: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
```

---

## 8. Seed data: `lib/seed.ts` (verbatim)

Generated **relative to today** on every reset. It is deterministic: history uses a mulberry32 PRNG seeded with `20261024`. It produces 24 rooms, 48 guest profiles (including one duplicate pair and one blacklisted guest), 47 reservations (departing today, in house, arriving today, future, recently departed, one cancellation), their room charges, extras and payments, 7 housekeeping tasks, 30 days of revenue history, 8 audit entries, 2 seasons, 5 day rules and 3 promo codes.

```ts
import { parseISO } from 'date-fns'
import { HOTEL, ROOM_TYPES, ROUTE_ACCESS, type HotelSettings } from './config'
import { dateRange, isWeekend, nightsBetween, shift } from './dates'
import { withTaxes } from './pricing'
import type {
  AuditEntry,
  Charge,
  DayRule,
  Dept,
  Guest,
  HistoryDay,
  HkStatus,
  Payment,
  PayMethod,
  Promo,
  RatePlan,
  Reservation,
  ResStatus,
  Room,
  Role,
  RoomTypeId,
  Season,
  Source,
  Task,
} from './types'

export interface HotelData {
  businessDate: string
  nightAuditDone: boolean
  rooms: Room[]
  guests: Guest[]
  reservations: Reservation[]
  charges: Charge[]
  payments: Payment[]
  tasks: Task[]
  audit: AuditEntry[]
  history: HistoryDay[]
  tickets: import('./types').PosTicket[]
  counters: { reservation: number; check: number; invoice: number; id: number }
  baseRates: Record<RoomTypeId, number>
  weekendUplift: number
  seasons: Season[]
  dayRules: Record<string, DayRule>
  promos: Promo[]
  settings: Partial<HotelSettings>
  permissions: Record<string, Role[]>
  voidNeedsApproval: boolean
}

/** Deterministic PRNG so every reset produces the same history. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ROOM_LAYOUT: [string, RoomTypeId][] = [
  ['101', 'STD'], ['102', 'STD'], ['103', 'STD'], ['104', 'STD'], ['105', 'STD'], ['106', 'STD'], ['107', 'DLX'], ['108', 'DLX'],
  ['201', 'STD'], ['202', 'STD'], ['203', 'STD'], ['204', 'STD'], ['205', 'DLX'], ['206', 'DLX'], ['207', 'DLX'], ['208', 'DLX'],
  ['301', 'DLX'], ['302', 'DLX'], ['303', 'DLX'], ['304', 'DLX'], ['305', 'EXS'], ['306', 'EXS'], ['307', 'EXS'], ['308', 'EXS'],
]

const HK_OVERRIDES: Record<string, HkStatus> = {
  '103': 'dirty',
  '104': 'dirty',
  '204': 'dirty',
  '303': 'dirty',
  '205': 'dirty',
  '306': 'dirty',
  '307': 'inspected',
  '304': 'ooo',
}

const GUESTS: Guest[] = [
  { id: 'g1', firstName: 'Daniel', lastName: 'Mensah', phone: '+233 24 418 2290', email: 'd.mensah@gmail.com', nationality: 'Ghanaian', stays: 1, preferences: ['Late check-out if possible'], idType: 'Passport', idNumber: 'G2281934' },
  { id: 'g2', firstName: 'Sarah', lastName: 'Whitfield', phone: '+44 7700 900412', email: 'sarah.whitfield@outlook.com', nationality: 'British', stays: 0, preferences: ['Non-smoking', 'Extra pillows'], idType: 'Passport', idNumber: '553019824' },
  { id: 'g3', firstName: 'Ibrahim', lastName: 'Musa', phone: '+234 803 221 7745', email: 'ibmusa@yahoo.com', nationality: 'Nigerian', stays: 3, preferences: [], idType: 'NIN slip', idNumber: '28817362514' },
  { id: 'g4', firstName: 'Chiamaka', lastName: 'Nwosu', phone: '+234 809 774 1203', email: 'chiamaka@nwosulegal.com', nationality: 'Nigerian', vip: true, stays: 6, preferences: ['High floor', 'Still water on arrival', 'Quiet room away from lift'], idType: "Driver's licence", idNumber: 'LAG-AKW-77213' },
  { id: 'g5', firstName: 'Oluwaseun', lastName: 'Adeyemi', phone: '+234 806 553 0981', email: 'seun.adeyemi@kestrelenergy.ng', nationality: 'Nigerian', company: 'Kestrel Energy Ltd', stays: 9, preferences: ['Corporate rate', 'Invoice to company'], idType: 'Company ID', idNumber: 'KEL-0442' },
  { id: 'g6', firstName: 'Emeka', lastName: 'Okonkwo', phone: '+234 802 119 6640', email: 'emeka.okonkwo@gmail.com', nationality: 'Nigerian', stays: 2, preferences: [], idType: 'NIN slip', idNumber: '30182746551' },
  { id: 'g7', firstName: 'Fatima', lastName: 'Bello', phone: '+234 815 330 2287', email: 'fatimabello@hotmail.com', nationality: 'Nigerian', stays: 0, preferences: ['Halal meals'], idType: 'International passport', idNumber: 'B03318472' },
  { id: 'g8', firstName: 'Michael', lastName: 'Brennan', phone: '+1 617 555 0193', email: 'mbrennan@atlasgrid.com', nationality: 'American', stays: 1, preferences: ['Airport transfer'], idType: 'Passport', idNumber: '674402918' },
  { id: 'g9', firstName: 'Ngozi', lastName: 'Eze', phone: '+234 817 004 5512', email: 'ngozi.eze@gmail.com', nationality: 'Nigerian', stays: 4, preferences: ['Ground floor'], idType: 'NIN slip', idNumber: '22910483376' },
  { id: 'g10', firstName: 'Pierre', lastName: 'Lambert', phone: '+33 6 12 44 80 19', email: 'p.lambert@orange.fr', nationality: 'French', stays: 0, preferences: ['French-speaking staff'], idType: 'Passport', idNumber: '19AV22871' },
  { id: 'g11', firstName: 'Kunle', lastName: 'Ogunleye', phone: '+234 805 661 9024', email: 'kunle.o@kestrelenergy.ng', nationality: 'Nigerian', company: 'Kestrel Energy Ltd', stays: 5, preferences: ['Long stay', 'Weekly laundry'], idType: 'Company ID', idNumber: 'KEL-0519' },
  { id: 'g12', firstName: 'Halima', lastName: 'Sule', phone: '+234 810 448 7731', email: 'halima.sule@gmail.com', nationality: 'Nigerian', stays: 1, preferences: [], idType: 'NIN slip', idNumber: '19284736501' },
  { id: 'g13', firstName: 'Folake', lastName: 'Adebayo', phone: '+234 803 990 1146', email: 'folake@adebayoarchitects.com', nationality: 'Nigerian', vip: true, stays: 8, preferences: ['Lagoon view', 'Fresh fruit in room', 'Feather-free pillows'], idType: 'International passport', idNumber: 'A11938205' },
  { id: 'g14', firstName: 'Tobi', lastName: 'Akinola', phone: '+234 816 225 4409', email: 'tobi.akinola@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g15', firstName: 'Aisha', lastName: 'Abubakar', phone: '+234 802 773 0182', email: 'aisha.abubakar@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g16', firstName: 'Yusuf', lastName: 'Danjuma', phone: '+234 807 330 9921', email: 'ydanjuma@gmail.com', nationality: 'Nigerian', stays: 2, preferences: ['Twin beds'] },
  { id: 'g17', firstName: 'Amaka', lastName: 'Obi', phone: '+234 813 552 7740', email: 'amaka.obi@gmail.com', nationality: 'Nigerian', stays: 1, preferences: [] },
  { id: 'g18', firstName: 'Rachel', lastName: 'Osei', phone: '+233 20 771 4432', email: 'rachel.osei@gmail.com', nationality: 'Ghanaian', stays: 0, preferences: [] },
  { id: 'g19', firstName: 'Bayo', lastName: 'Adekunle', phone: '+234 802 441 0087', email: 'bayo.adekunle@gmail.com', nationality: 'Nigerian', stays: 3, preferences: [] },
  { id: 'g20', firstName: 'Elena', lastName: 'Petrova', phone: '+49 151 2233 8841', email: 'elena.petrova@gmx.de', nationality: 'German', stays: 0, preferences: ['Vegetarian'] },
  { id: 'g21', firstName: 'Chidi', lastName: 'Anyanwu', phone: '+234 806 118 2205', email: 'chidi.anyanwu@kestrelenergy.ng', nationality: 'Nigerian', company: 'Kestrel Energy Ltd', stays: 2, preferences: [] },
  { id: 'g22', firstName: 'Hannah', lastName: 'Koenig', phone: '+41 79 334 12 09', email: 'hkoenig@bluewin.ch', nationality: 'Swiss', stays: 0, preferences: [] },
  { id: 'g23', firstName: 'Segun', lastName: 'Afolabi', phone: '+234 809 662 3381', email: 'segun.afolabi@gmail.com', nationality: 'Nigerian', stays: 1, preferences: [] },
  { id: 'g24', firstName: 'Zainab', lastName: 'Lawal', phone: '+234 818 207 6654', email: 'zainab.lawal@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g25', firstName: 'Victor', lastName: 'Eze', phone: '+234 803 774 5520', email: 'victor.eze@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g26', firstName: 'Lola', lastName: 'Martins', phone: '+234 805 210 9937', email: 'lola.martins@gmail.com', nationality: 'Nigerian', stays: 2, preferences: [] },
  { id: 'g27', firstName: 'James', lastName: 'Okafor', phone: '+234 812 900 3346', email: 'james.okafor@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g28', firstName: 'Mariam', lastName: 'Yusuf', phone: '+234 806 334 7782', email: 'mariam.yusuf@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g29', firstName: 'Ifeoma', lastName: 'Chukwu', phone: '+234 803 118 4420', email: 'ifeoma.chukwu@gmail.com', nationality: 'Nigerian', stays: 1, preferences: [] },
  { id: 'g30', firstName: 'Thomas', lastName: 'Reid', phone: '+44 7911 123456', email: 't.reid@reidconsult.co.uk', nationality: 'British', stays: 0, preferences: [] },
  { id: 'g31', firstName: 'Bisi', lastName: 'Lawal', phone: '+234 802 556 1023', email: 'bisi.lawal@gmail.com', nationality: 'Nigerian', stays: 2, preferences: [] },
  { id: 'g32', firstName: 'Kelechi', lastName: 'Nnaji', phone: '+234 816 772 3305', email: 'kelechi.nnaji@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g33', firstName: 'Adebola', lastName: 'Ogunbiyi', phone: '+234 809 112 4478', email: 'bola.ogunbiyi@gmail.com', nationality: 'Nigerian', stays: 1, preferences: [] },
  { id: 'g34', firstName: 'Samuel', lastName: 'Owusu', phone: '+233 24 667 1092', email: 's.owusu@gmail.com', nationality: 'Ghanaian', stays: 0, preferences: [] },
  { id: 'g35', firstName: 'Olivia', lastName: 'Hartmann', phone: '+49 160 552 7718', email: 'o.hartmann@web.de', nationality: 'German', stays: 0, preferences: ['Quiet room'] },
  { id: 'g36', firstName: 'Nnamdi', lastName: 'Okeke', phone: '+234 803 559 2210', email: 'nnamdi.okeke@gmail.com', nationality: 'Nigerian', stays: 3, preferences: [] },
  { id: 'g37', firstName: 'Bukola', lastName: 'Alade', phone: '+234 806 220 1934', email: 'bukola.alade@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  { id: 'g38', firstName: 'David', lastName: 'Clarke', phone: '+44 7700 900877', email: 'dclarke@clarkeassoc.co.uk', nationality: 'British', stays: 0, preferences: [] },
  { id: 'g39', firstName: 'Ifeanyi', lastName: 'Umeh', phone: '+234 805 442 0193', email: 'ifeanyi.umeh@kestrelenergy.ng', nationality: 'Nigerian', company: 'Kestrel Energy Ltd', stays: 4, preferences: [] },
  { id: 'g40', firstName: 'Marco', lastName: 'Bianchi', phone: '+39 347 112 9083', email: 'marco.bianchi@libero.it', nationality: 'Italian', stays: 0, preferences: [] },
  { id: 'g41', firstName: 'Temitope', lastName: 'Ajayi', phone: '+234 802 980 3375', email: 'tope.ajayi@gmail.com', nationality: 'Nigerian', vip: true, stays: 5, preferences: ['Lagoon view'] },
  { id: 'g42', firstName: 'Grace', lastName: 'Okoro', phone: '+234 813 664 2290', email: 'grace.okoro@gmail.com', nationality: 'Nigerian', stays: 1, preferences: [] },
  { id: 'g43', firstName: 'Kofi', lastName: 'Boateng', phone: '+233 50 118 2245', email: 'kofi.boateng@gmail.com', nationality: 'Ghanaian', stays: 0, preferences: [] },
  { id: 'g44', firstName: 'Usman', lastName: 'Garba', phone: '+234 806 773 1188', email: 'usman.garba@gmail.com', nationality: 'Nigerian', stays: 2, preferences: [] },
  { id: 'g45', firstName: 'Chioma', lastName: 'Eze', phone: '+234 809 440 7726', email: 'chioma.eze@gmail.com', nationality: 'Nigerian', stays: 0, preferences: [] },
  // Same person as g4, booked once by phone with a personal email: shows up as a possible duplicate.
  { id: 'g47', firstName: 'Chiamaka', lastName: 'Nwosu', phone: '0809 774 1203', email: 'chiamaka.nwosu@gmail.com', nationality: 'Nigerian', stays: 2, preferences: ['Extra towels'] },
  { id: 'g48', firstName: 'Peter', lastName: 'Adamu', phone: '+234 807 115 6623', email: 'p.adamu@yahoo.com', nationality: 'Nigerian', stays: 1, preferences: [], blacklist: { reason: 'Left without settling a ₦145,000 bill (Room 206, March 2026)', at: '2026-03-14T09:30:00', by: 'u-gm' } },
  { id: 'g46', firstName: 'Ahmed', lastName: 'Saleh', phone: '+971 50 334 8812', email: 'a.saleh@gulfline.ae', nationality: 'Emirati', stays: 0, preferences: [] },
]

interface ResSpec {
  guest: string
  room: string | null
  type: RoomTypeId
  in: number
  out: number
  status: ResStatus
  source: Source
  plan?: RatePlan
  adults?: number
  children?: number
  eta?: string
  notes?: string
  /** 'full' = whole stay prepaid, number = fixed amount. */
  paid?: { method: PayMethod; amount: number | 'full' | 'night'; ref?: string }
  extras?: { day: number; dept: Dept; desc: string; amount: number }[]
}

const RESERVATIONS: ResSpec[] = [
  // Departing today
  { guest: 'g1', room: '203', type: 'STD', in: -3, out: 0, status: 'checked_in', source: 'Booking.com', notes: 'Pay at hotel (Booking.com)',
    extras: [
      { day: -2, dept: 'Restaurant', desc: 'Restaurant · Check #1031', amount: 18500 },
      { day: -1, dept: 'Bar', desc: 'Pool bar · Check #1036', amount: 9000 },
      { day: -1, dept: 'Laundry', desc: 'Laundry · 4 items', amount: 6000 },
    ] },
  { guest: 'g2', room: '302', type: 'DLX', in: -2, out: 0, status: 'checked_in', source: 'Website', plan: 'Bed & breakfast',
    paid: { method: 'Paystack', amount: 60000, ref: 'PSK-T88213004' },
    extras: [
      { day: -2, dept: 'Room service', desc: 'Room service · Check #1029', amount: 12000 },
      { day: -1, dept: 'Minibar', desc: 'Minibar · 2 items', amount: 3500 },
    ] },
  { guest: 'g3', room: '106', type: 'STD', in: -1, out: 0, status: 'checked_in', source: 'Walk-in', paid: { method: 'Cash', amount: 'full' } },
  // Staying over
  { guest: 'g4', room: '306', type: 'EXS', in: -2, out: 2, status: 'checked_in', source: 'Phone', notes: 'VIP — GM welcome amenity delivered',
    paid: { method: 'Bank transfer', amount: 200000, ref: 'TRF/ZEN/77120' },
    extras: [
      { day: -2, dept: 'Transport', desc: 'Airport pickup (MMIA)', amount: 25000 },
      { day: -1, dept: 'Room service', desc: 'Room service · Check #1037', amount: 15500 },
    ] },
  { guest: 'g5', room: '205', type: 'DLX', in: -4, out: 1, status: 'checked_in', source: 'Corporate', plan: 'Corporate', notes: 'Bill to Kestrel Energy Ltd (city ledger)',
    extras: [
      { day: -3, dept: 'Restaurant', desc: 'Restaurant · Check #1018', amount: 22000 },
      { day: -2, dept: 'Laundry', desc: 'Laundry · 6 items', amount: 8500 },
    ] },
  { guest: 'g6', room: '101', type: 'STD', in: -1, out: 3, status: 'checked_in', source: 'Website', paid: { method: 'Paystack', amount: 'full', ref: 'PSK-T88207731' } },
  { guest: 'g7', room: '207', type: 'DLX', in: -1, out: 1, status: 'checked_in', source: 'Booking.com' },
  { guest: 'g8', room: '308', type: 'EXS', in: -3, out: 4, status: 'checked_in', source: 'Expedia', paid: { method: 'Card', amount: 300000, ref: 'POS-AUTH 448210' },
    extras: [
      { day: -3, dept: 'Bar', desc: 'Lobby bar · Check #1022', amount: 14000 },
      { day: -1, dept: 'Restaurant', desc: 'Restaurant · Check #1034', amount: 26500 },
    ] },
  { guest: 'g9', room: '102', type: 'STD', in: -2, out: 1, status: 'checked_in', source: 'Phone', paid: { method: 'Cash', amount: 100000 } },
  { guest: 'g10', room: '301', type: 'DLX', in: -1, out: 2, status: 'checked_in', source: 'Booking.com' },
  { guest: 'g11', room: '201', type: 'STD', in: -1, out: 6, status: 'checked_in', source: 'Corporate', plan: 'Corporate', paid: { method: 'Bank transfer', amount: 150000, ref: 'TRF/GTB/30981' },
    extras: [{ day: -1, dept: 'Laundry', desc: 'Laundry · 9 items', amount: 12000 }] },
  { guest: 'g12', room: '108', type: 'DLX', in: -2, out: 3, status: 'checked_in', source: 'Website', paid: { method: 'Paystack', amount: 'full', ref: 'PSK-T88199420' } },
  // Arriving today
  { guest: 'g13', room: '307', type: 'EXS', in: 0, out: 3, status: 'confirmed', source: 'Website', eta: '14:00', adults: 2, notes: 'VIP — anniversary. Fruit plate and card in room.',
    paid: { method: 'Paystack', amount: 'night', ref: 'PSK-T88231195' } },
  { guest: 'g14', room: '104', type: 'STD', in: 0, out: 2, status: 'confirmed', source: 'Phone', eta: '16:30' },
  { guest: 'g15', room: '206', type: 'DLX', in: 0, out: 1, status: 'confirmed', source: 'Booking.com', eta: '19:00' },
  { guest: 'g16', room: null, type: 'STD', in: 0, out: 2, status: 'confirmed', source: 'Phone', eta: '21:00', notes: 'Requested twin beds' },
  // Future
  { guest: 'g17', room: '202', type: 'STD', in: 1, out: 4, status: 'confirmed', source: 'Website', paid: { method: 'Paystack', amount: 'full', ref: 'PSK-T88240017' } },
  { guest: 'g18', room: '303', type: 'DLX', in: 2, out: 5, status: 'confirmed', source: 'Booking.com' },
  { guest: 'g19', room: '105', type: 'STD', in: 3, out: 6, status: 'confirmed', source: 'Phone' },
  { guest: 'g20', room: '305', type: 'EXS', in: 4, out: 7, status: 'confirmed', source: 'Expedia' },
  { guest: 'g21', room: '207', type: 'DLX', in: 2, out: 4, status: 'confirmed', source: 'Corporate', plan: 'Corporate' },
  { guest: 'g22', room: '107', type: 'DLX', in: 5, out: 9, status: 'confirmed', source: 'Website', paid: { method: 'Paystack', amount: 'night', ref: 'PSK-T88241102' } },
  { guest: 'g23', room: '104', type: 'STD', in: 3, out: 5, status: 'confirmed', source: 'Phone' },
  { guest: 'g24', room: '306', type: 'EXS', in: 5, out: 8, status: 'confirmed', source: 'Website', paid: { method: 'Paystack', amount: 'night', ref: 'PSK-T88241388' } },
  { guest: 'g25', room: '208', type: 'DLX', in: 1, out: 3, status: 'confirmed', source: 'Booking.com' },
  { guest: 'g26', room: '101', type: 'STD', in: 6, out: 9, status: 'confirmed', source: 'Phone' },
  { guest: 'g27', room: null, type: 'DLX', in: 1, out: 3, status: 'confirmed', source: 'Booking.com', notes: 'OTA booking — assign room' },
  { guest: 'g28', room: null, type: 'STD', in: 2, out: 4, status: 'confirmed', source: 'Expedia', notes: 'OTA booking — assign room' },
  { guest: 'g44', room: '102', type: 'STD', in: 4, out: 8, status: 'confirmed', source: 'Phone' },
  { guest: 'g46', room: '205', type: 'DLX', in: 5, out: 8, status: 'confirmed', source: 'Booking.com' },
  { guest: 'g39', room: '206', type: 'DLX', in: 6, out: 9, status: 'confirmed', source: 'Corporate', plan: 'Corporate' },
  { guest: 'g45', room: '303', type: 'DLX', in: 6, out: 9, status: 'confirmed', source: 'Website', paid: { method: 'Paystack', amount: 'night', ref: 'PSK-T88242210' } },
  { guest: 'g37', room: '103', type: 'STD', in: 7, out: 10, status: 'confirmed', source: 'Website', paid: { method: 'Paystack', amount: 'full', ref: 'PSK-T88242517' } },
  { guest: 'g40', room: '302', type: 'DLX', in: 7, out: 12, status: 'confirmed', source: 'Expedia' },
  { guest: 'g38', room: '204', type: 'STD', in: 8, out: 11, status: 'confirmed', source: 'Booking.com' },
  { guest: 'g41', room: '307', type: 'EXS', in: 8, out: 10, status: 'confirmed', source: 'Phone', notes: 'VIP — returning guest' },
  { guest: 'g42', room: '202', type: 'STD', in: 9, out: 13, status: 'confirmed', source: 'Website' },
  { guest: 'g43', room: '208', type: 'DLX', in: 10, out: 12, status: 'confirmed', source: 'Booking.com' },
  { guest: 'g47', room: '301', type: 'DLX', in: 11, out: 13, status: 'confirmed', source: 'Phone', notes: 'Booked by phone — check for existing profile' },
  // More in-house guests so tonight reads like a normal Saturday
  { guest: 'g33', room: '105', type: 'STD', in: -1, out: 2, status: 'checked_in', source: 'Phone', paid: { method: 'Cash', amount: 50000 } },
  { guest: 'g34', room: '208', type: 'DLX', in: -2, out: 1, status: 'checked_in', source: 'Booking.com' },
  { guest: 'g35', room: '305', type: 'EXS', in: -1, out: 3, status: 'checked_in', source: 'Expedia', paid: { method: 'Card', amount: 'full', ref: 'POS-AUTH 451187' } },
  { guest: 'g36', room: '202', type: 'STD', in: -2, out: 1, status: 'checked_in', source: 'Website', paid: { method: 'Paystack', amount: 'full', ref: 'PSK-T88201164' },
    extras: [{ day: -1, dept: 'Restaurant', desc: 'Restaurant · Check #1035', amount: 13500 }] },
  // Recent departures and a cancellation
  { guest: 'g29', room: '103', type: 'STD', in: -4, out: -1, status: 'checked_out', source: 'Website', paid: { method: 'Paystack', amount: 'full', ref: 'PSK-T88170023' } },
  { guest: 'g30', room: '204', type: 'STD', in: -3, out: -1, status: 'checked_out', source: 'Booking.com', paid: { method: 'Card', amount: 'full', ref: 'POS-AUTH 440913' } },
  { guest: 'g31', room: '303', type: 'DLX', in: -5, out: -1, status: 'checked_out', source: 'Phone', paid: { method: 'Bank transfer', amount: 'full', ref: 'TRF/ACC/11873' } },
  { guest: 'g32', room: '202', type: 'STD', in: 4, out: 6, status: 'cancelled', source: 'Website' },
]

export function buildSeed(today: string): HotelData {
  const rand = mulberry32(20261024)
  const now = Date.now()
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString()
  let idSeq = 1
  const nextId = (prefix: string) => `${prefix}${idSeq++}`

  const rooms: Room[] = ROOM_LAYOUT.map(([number, typeId]) => ({
    id: `r${number}`,
    number,
    typeId,
    floor: Number(number[0]),
    hk: HK_OVERRIDES[number] ?? 'clean',
    oooReason: number === '304' ? 'AC compressor fault — technician booked' : undefined,
  }))

  const reservations: Reservation[] = []
  const charges: Charge[] = []
  const payments: Payment[] = []
  let resCounter = 24811

  for (const spec of RESERVATIONS) {
    const type = ROOM_TYPES.find((t) => t.id === spec.type)!
    const plan = spec.plan ?? 'Room only'
    const rate = plan === 'Corporate' ? Math.round(type.rate * 0.85) : plan === 'Bed & breakfast' ? type.rate + 8000 : type.rate
    const checkIn = shift(today, spec.in)
    const checkOut = shift(today, spec.out)
    const id = nextId('res')
    const roomNo = spec.room
    const posted: string[] = []

    if (spec.status === 'checked_in' || spec.status === 'checked_out') {
      for (const night of dateRange(checkIn, nightsBetween(checkIn, checkOut))) {
        if (night >= today) break
        posted.push(night)
        charges.push({
          id: nextId('c'),
          resId: id,
          date: night,
          time: `${night}T23:55:00`,
          dept: 'Room',
          desc: `Room ${roomNo} · ${plan}`,
          amount: rate,
          by: 'system',
        })
      }
    }
    for (const extra of spec.extras ?? []) {
      const date = shift(today, extra.day)
      charges.push({ id: nextId('c'), resId: id, date, time: `${date}T20:${String(10 + idSeq).slice(-2)}:00`, dept: extra.dept, desc: extra.desc, amount: extra.amount, by: extra.dept === 'Laundry' ? 'u-fd' : 'u-pos' })
    }

    if (spec.paid) {
      const nights = nightsBetween(checkIn, checkOut)
      const extrasNet = (spec.extras ?? []).reduce((s, e) => s + e.amount, 0)
      const amount =
        spec.paid.amount === 'full'
          ? withTaxes(rate * nights + extrasNet).total
          : spec.paid.amount === 'night'
            ? withTaxes(rate).total
            : spec.paid.amount
      const paidDate = shift(today, Math.min(spec.in, 0) - (spec.status === 'confirmed' ? 3 : 0))
      payments.push({ id: nextId('p'), resId: id, time: `${paidDate}T11:20:00`, method: spec.paid.method, amount, ref: spec.paid.ref, by: spec.paid.method === 'Paystack' ? 'web' : 'u-fd' })
    }

    reservations.push({
      id,
      code: `${HOTEL.codePrefix}-${resCounter++}`,
      guestId: spec.guest,
      typeId: spec.type,
      roomId: roomNo ? `r${roomNo}` : null,
      checkIn,
      checkOut,
      adults: spec.adults ?? (spec.type === 'STD' ? 1 : 2),
      children: spec.children ?? 0,
      status: spec.status,
      source: spec.source,
      ratePlan: plan,
      rate,
      eta: spec.eta,
      notes: spec.notes,
      createdAt: `${shift(today, Math.min(spec.in, 0) - 6)}T10:00:00`,
      createdBy: spec.source === 'Website' ? 'web' : 'u-fd',
      checkedInAt: spec.status !== 'confirmed' && spec.status !== 'cancelled' ? `${checkIn}T15:10:00` : undefined,
      checkedOutAt: spec.status === 'checked_out' ? `${checkOut}T11:40:00` : undefined,
      postedNights: posted,
      invoiceNo: spec.status === 'checked_out' ? `INV-${String(8840 + reservations.length).padStart(6, '0')}` : undefined,
      cancelReason: spec.status === 'cancelled' ? 'Guest changed travel plans' : undefined,
    })
  }

  const tasks: Task[] = [
    { id: nextId('t'), roomId: 'r104', type: 'Departure clean', assignee: 'u-hk', status: 'todo', createdAt: hoursAgo(3), note: 'Arrival today, ETA 16:30. Clean first.' },
    { id: nextId('t'), roomId: 'r204', type: 'Departure clean', assignee: 'u-hk', status: 'in_progress', createdAt: hoursAgo(3), startedAt: hoursAgo(0.4) },
    { id: nextId('t'), roomId: 'r103', type: 'Departure clean', assignee: 'hk-2', status: 'todo', createdAt: hoursAgo(3) },
    { id: nextId('t'), roomId: 'r306', type: 'Stay-over', assignee: 'u-hk', status: 'todo', createdAt: hoursAgo(3), note: 'VIP. Replace still water, guest prefers service after 11:00.' },
    { id: nextId('t'), roomId: 'r205', type: 'Stay-over', assignee: 'hk-3', status: 'todo', createdAt: hoursAgo(3) },
    { id: nextId('t'), roomId: 'r303', type: 'Departure clean', assignee: 'hk-3', status: 'todo', createdAt: hoursAgo(3) },
    { id: nextId('t'), roomId: 'r107', type: 'Inspection', assignee: 'hk-sup', status: 'todo', createdAt: hoursAgo(2), note: 'Cleaned yesterday evening, needs sign-off.' },
  ]

  const history: HistoryDay[] = dateRange(shift(today, -30), 30).map((date) => {
    const weekend = isWeekend(date)
    const sunday = parseISO(date).getDay() === 0
    const occ = Math.min(0.96, 0.58 + (weekend ? 0.22 : sunday ? 0.04 : 0) + rand() * 0.14)
    const roomsSold = Math.round(occ * 23)
    const adr = Math.round((48500 + rand() * 6500 + (weekend ? 3500 : 0)) / 100) * 100
    const roomRevenue = roomsSold * adr
    const fnbRevenue = Math.round((roomRevenue * (0.24 + rand() * 0.09) + (weekend ? 180000 * rand() : 0)) / 500) * 500
    const otherRevenue = Math.round((roomRevenue * (0.035 + rand() * 0.03)) / 500) * 500
    const weights: Record<Source, number> = {
      Website: 0.22 + rand() * 0.06,
      'Booking.com': 0.26 + rand() * 0.06,
      Expedia: 0.07 + rand() * 0.03,
      Phone: 0.15 + rand() * 0.04,
      'Walk-in': 0.09 + rand() * 0.04,
      Corporate: 0.12 + rand() * 0.04,
    }
    const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0)
    const bySource = Object.fromEntries(
      Object.entries(weights).map(([k, w]) => [k, Math.round((roomRevenue * w) / totalWeight)]),
    ) as Record<Source, number>
    return { date, roomsSold, roomRevenue, fnbRevenue, otherRevenue, bySource }
  })

  const yesterday = shift(today, -1)
  const postedLastNight = charges.filter((c) => c.dept === 'Room' && c.date === yesterday).length
  const byCode = (guestId: string) => reservations.find((r) => r.guestId === guestId)!.code

  const audit = ([
    { id: nextId('a'), at: hoursAgo(9.5), userId: 'system', module: 'System', action: 'Night audit closed', detail: `Business date ${yesterday} closed · ${postedLastNight} room charges posted`, ref: yesterday },
    { id: nextId('a'), at: hoursAgo(7.2), userId: 'web', module: 'Reservations', action: 'Online booking', detail: `New booking for Hannah Koenig · Deluxe King · deposit via Paystack`, ref: byCode('g22') },
    { id: nextId('a'), at: hoursAgo(5.1), userId: 'u-gm', module: 'Maintenance', action: 'Room out of order', detail: 'Room 304 blocked: AC compressor fault — technician booked' },
    { id: nextId('a'), at: hoursAgo(4.4), userId: 'u-fd', module: 'Front desk', action: 'Check-out', detail: 'Bisi Lawal checked out of Room 303 · balance settled', ref: byCode('g31') },
    { id: nextId('a'), at: hoursAgo(4.0), userId: 'u-fd', module: 'Reservations', action: 'Booking cancelled', detail: 'Kelechi Nnaji cancelled · outside 48h window, no fee', ref: byCode('g32') },
    { id: nextId('a'), at: hoursAgo(3.1), userId: 'u-gm', module: 'Housekeeping', action: 'Tasks assigned', detail: '7 housekeeping tasks assigned for today' },
    { id: nextId('a'), at: hoursAgo(1.6), userId: 'u-pos', module: 'POS', action: 'Void approved', detail: 'Check #1040: 1 × Heineken 60cl voided (wrong item) · approved by Adaeze Okafor' },
    { id: nextId('a'), at: hoursAgo(0.4), userId: 'u-hk', module: 'Housekeeping', action: 'Cleaning started', detail: 'Room 204 · Departure clean' },
  ] satisfies AuditEntry[]).reverse()

  return {
    businessDate: today,
    nightAuditDone: false,
    rooms,
    // Roughly two in three guests opted in to marketing when they first booked.
    guests: GUESTS.map((g, i) => ({ ...g, marketing: g.marketing ?? i % 3 !== 2 })),
    reservations,
    charges,
    payments,
    tasks,
    audit,
    history,
    tickets: [],
    counters: { reservation: resCounter, check: 1043, invoice: 8851, id: idSeq + 1000 },
    baseRates: { STD: 35000, DLX: 50000, EXS: 85000 },
    weekendUplift: 0.1,
    seasons: [
      { id: 'se1', name: 'Trade fair week', start: shift(today, 5), end: shift(today, 9), adjust: 0.15 },
      { id: 'se2', name: 'Festive peak', start: `${today.slice(0, 4)}-12-18`, end: `${Number(today.slice(0, 4)) + 1}-01-03`, adjust: 0.35 },
    ],
    dayRules: {
      [`EXS|${shift(today, 1)}`]: { price: 95000 },
      [`STD|${shift(today, 6)}`]: { stopSell: true },
      [`STD|${shift(today, 7)}`]: { stopSell: true },
      [`DLX|${shift(today, 5)}`]: { minStay: 2 },
      [`EXS|${shift(today, 5)}`]: { minStay: 2 },
    },
    promos: [
      { code: 'DIRECT10', percent: 10, validUntil: shift(today, 60), uses: 14, active: true, note: 'Website exclusive' },
      { code: 'KESTREL15', percent: 15, validUntil: shift(today, 200), uses: 9, active: true, note: 'Kestrel Energy staff' },
      { code: 'RAINY20', percent: 20, validUntil: shift(today, -12), uses: 31, active: false, note: 'Rainy-season campaign (ended)' },
    ],
    settings: {},
    permissions: structuredClone(ROUTE_ACCESS),
    voidNeedsApproval: true,
  }
}
```

Story beats the seed sets up (the demo script relies on these):
- **Departing today with a balance:** Daniel Mensah, Room 203 (Booking.com, pay at hotel, has a Laundry charge to void). Sarah Whitfield (302) and Ibrahim Musa (106) also depart today.
- **VIP arrival:** Folake Adebayo, Room 307 (Executive Suite, inspected), anniversary, first night prepaid via Paystack.
- **Arrival into a dirty room:** Tobi Akinola, Room 104 (dirty, with Grace's "Departure clean" task noting "Arrival today, ETA 16:30. Clean first.").
- **Unassigned arrival:** Yusuf Danjuma, Standard, no room, wants twin beds. Further unassigned OTA bookings arrive in 1 and 2 days.
- **Out of order:** Room 304, "AC compressor fault — technician booked".
- **Duplicate profiles:** Chiamaka Nwosu `g4` (VIP, in house in 306) and `g47` (same phone in local format `0809 774 1203`, personal Gmail, future phone booking in 301).
- **Blacklisted:** Peter Adamu `g48`, "Left without settling a ₦145,000 bill (Room 206, March 2026)".
- **Corporate:** Kestrel Energy Ltd guests (Oluwaseun Adeyemi in 205, billed to city ledger; Kunle Ogunleye long stay).
- **Rate calendar:** "Trade fair week" season +15% from today+5 to today+9; "Festive peak" +35% from 18 Dec to 3 Jan; Executive Suite special rate ₦95,000 tomorrow; Standard closed on today+6 and +7; 2-night minimum for Deluxe and Executive arrivals on today+5.
- **Promos:** `DIRECT10` (10%, active, website exclusive), `KESTREL15` (15%, active), `RAINY20` (20%, inactive and expired).

---

## 9. State management: `lib/store.ts`

`'use client'`. Three zustand v5 stores.

### 9.1 Types exported

```ts
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }
export interface PaymentInput { method: PayMethod; amount: number; ref?: string }
export interface NewReservationInput {
  guest: { id?: string; firstName: string; lastName: string; phone: string; email: string; nationality?: string; marketing?: boolean }
  typeId: RoomTypeId; roomId: string | null; checkIn: string; checkOut: string
  adults: number; children: number; source: Source; ratePlan: RatePlan
  rate?: number; eta?: string; notes?: string; payment?: PaymentInput
  extras?: { dept: Dept; desc: string; amount: number }[]; promoCode?: string; createdBy?: string
}
export interface CheckInInput { roomId: string; idType: string; idNumber: string; idFile?: string; signature: string; payment?: PaymentInput }
export type HotelState = HotelData & Actions
export const STORAGE_KEY = 'hms-demo-data-v2'
export function pendingNights(res: Reservation, businessDate: string): string[]
```

`pendingNights`: the nights of the stay that are `< businessDate` and not in `postedNights`. **Special case:** if that list is empty, nothing has been posted yet, and `checkIn === businessDate` (a same-day check-out), return `[businessDate]` so that at least one night is charged.

### 9.2 `useSession` store (who is signed in)

`create(persist({ userId: null, login(id), logout() }, { name: 'hms-demo-session', storage: createJSONStorage(() => sessionStorage), skipHydration: true }))`. It uses **sessionStorage**, so each browser tab or window can be signed in as a different user (essential for the two-window housekeeping demo). The current actor for logging is `useSession.getState().userId ?? 'system'`.

### 9.3 `useHotel` store (all hotel data plus actions)

- `persist` middleware: `name: STORAGE_KEY` (`'hms-demo-data-v2'`), `version: 2`, `storage: createJSONStorage(() => localStorage)`, `skipHydration: true`, and `partialize` that persists **only the `HotelData` keys** (derive the key list from an `EMPTY: HotelData` object: empty arrays, zero counters, `baseRates` all 0, `voidNeedsApproval: true`, and so on). The initial state is `EMPTY` plus the actions.
- **Settings application:** `applySettings(settings) = Object.assign(HOTEL, structuredClone(HOTEL_DEFAULTS), settings)`. After `create`, subscribe: `useHotel.subscribe((s, prev) => { if (s.settings !== prev.settings) applySettings(s.settings) })`. This keeps `HOTEL` in step after rehydration and cross-tab sync.
- **Internal helpers** (inside the store creator):
  - `id(prefix)`: increments `counters.id`, writes it back, returns `prefix + n`.
  - `log(module, action, detail, ref?, userId = actor())`: prepends `{ id: id('a'), at: new Date().toISOString(), userId, module, action, detail, ref }` to `audit`, so the audit list is newest first. **Every mutating action logs** (see §17).
  - `guestName(guestId)` → `First Last` or `'Unknown guest'`. `roomNo(roomId)` → room number or `'—'`.
  - `conflictMessage(roomId, clash)` → `` `Room ${no} is already booked for ${guest} (${fmtDate(in)} – ${fmtDate(out)}). Double booking prevented.` ``
  - `recordPayments(resId, items, by = actor())`: drops items with amount ≤ 0, appends payments (`amount` rounded, `time` now), and logs one `Billing / Payment received` entry. Detail: `` `${naira(total)}${split} · ${guestName}` `` where split is ` (Cash ₦x + Card ₦y)` for several rows or ` by ${method}` for one.
  - `postRoomNight(res, night, by)`: appends a `Room` charge (`desc: "Room ${roomNo} · ${ratePlan}"`, `amount: res.rate`, `date: night`, `time: now`) and pushes `night` to `postedNights`.

### 9.4 Actions: exact behaviour

| Action | Behaviour |
|---|---|
| `reset()` | `set(buildSeed(todayISO()))`, then `applySettings({})`. |
| `ensureFresh()` | If there are no rooms, or `businessDate !== todayISO()`, call `reset()`. |
| `createReservation(input)` | Validate in order: (1) nights < 1 → error `Check-out must be at least one night after check-in.` (2) If `roomId` is given: the room is OOO → `Room ${n} is out of order and can't be sold.`; `findConflict` → `conflictMessage`. (3) If no room: `typeAvailability < 1` → `No ${typeName} rooms left for those dates.` Then create the guest if `input.guest.id` is missing (names trimmed, `nationality ?? 'Nigerian'`, `stays: 0`, `preferences: []`, `marketing`). Build the reservation: `code = ${HOTEL.codePrefix}-${counters.reservation}`, `status: 'confirmed'`, `rate: input.rate ?? nightlyRate(type, plan)`, `createdAt` now, `createdBy: input.createdBy ?? actor()`, `postedNights: []`. Increment `counters.reservation`. If `promoCode` is set, increment that promo's `uses`. Log `Reservations`, action `Online booking` when `createdBy === 'web'`, else `Reservation created`. Detail: `` `${guest} · ${type.name}[ · Room ${n}] · ${fmtDate(in)} – ${fmtDate(out)} (${nights} night|nights) · ${source}` ``, ref = code. Then post `extras` as charges dated `checkIn` by `createdBy`, and record `payment` (by `createdBy`). Returns `{ ok: true, reservation }`. **Does not check the blacklist**; that check is UI-only. |
| `moveReservation(id, roomId \| null, checkIn?)` | Errors: not found → `Reservation not found.`; checked_out or cancelled → `Closed reservations cannot be moved.` Nights are preserved: `newIn = checkIn ?? res.checkIn`, `newOut = shift(newIn, nights)`. For `checked_in`: dates changed → `Guest is in house — dates are locked. You can only move rooms.`; no room → `An in-house guest must stay assigned to a room.` For `confirmed` with `newIn < businessDate` → `A booking cannot be moved into the past.` Target room OOO → `` `Room ${n} is out of order (${oooReason}).` ``; conflict (ignoring itself) → conflictMessage. On success: update roomId and dates, set `typeId` to the target room's type (upgrade or downgrade). If the guest is in house and changed room, mark the **old room `dirty`**. Message parts: `Room A → B` (or `Unassigned from Room A`) and `dates d MMM → d MMM`, plus ` (room type changed to X)` on a type change. With no change, return `{ ok:true, message:'No change' }` and **do not log**. Otherwise log `Front desk / Room move` (in house) or `Reservations / Reservation amended`, detail `` `${guest}: ${parts.join(', ')}${upgrade}` ``. |
| `cancelReservation(id, reason, fee)` | If `fee > 0`, post a `Cancellation` charge `Late cancellation fee (1 night)` dated `businessDate`. Set `status: 'cancelled'`, `cancelReason`. Log `Reservations / Booking cancelled`, `` `${guest} · ${reason} · fee ₦x` `` or `` ` · no fee` ``. |
| `checkIn(id, input)` | Errors: not confirmed → `Only confirmed bookings can be checked in.`; `checkIn > businessDate` → `` `This booking arrives on ${fmtDate(checkIn,'d MMM yyyy')}.` ``; conflict → conflictMessage. On success: `status 'checked_in'`, `roomId`, `typeId` = room's type, `checkedInAt`, `signature` (PNG data URL), `idFile` (file name). Copy `idType` and `idNumber` to the guest. Log `Front desk / Check-in`, `` `${guest} checked in to Room ${n} · ID ${idType} verified · signature captured` ``. Then record the payment if given. Check-in is **allowed into a dirty room** (the UI warns). |
| `addCharge(resId, {dept, desc, amount})` | Charge dated `businessDate`, amount rounded, by actor. Log `Billing / Charge posted`, `` `${dept}: ${desc} ${naira(amount)} · ${guest}` ``. |
| `voidCharge(chargeId, reason, approvedBy)` | Ignore if missing or already void. Set `void: { reason, by: actor, approvedBy, at }`. Log `Billing / Charge voided`, `` `${desc} ${naira(amount)} · reason: ${reason}` `` plus ` · approved by manager` when `approvedBy !== actor`. |
| `addPayments(resId, items)` | `recordPayments`. |
| `checkOut(resId)` | Error unless checked in: `Only in-house guests can be checked out.` First post every `pendingNights` night (by actor). Recompute totals. If balance > 0 → `` `Outstanding balance of ${naira(b)} must be settled first.` `` (posted nights stay posted). Otherwise: `invoiceNo = INV-${pad6(counters.invoice)}`; status `checked_out`, `checkedOutAt`, `invoiceNo`; if `checkOut > businessDate` (early departure) set `checkOut = businessDate`. Room → `dirty`. Guest `stays + 1`. Append task `{ id: 't-${counters.id+1}', roomId, type:'Departure clean', assignee:'u-hk', status:'todo', note:'Guest just checked out.' }`. Increment the invoice and id counters. Log `Front desk / Check-out`, `` `${guest} checked out of Room ${n} · invoice ${inv} · room sent to housekeeping` ``. Returns `{ ok, invoiceNo }`. |
| `postTicket({outlet, table?, lines, settlement, resId?})` | Empty → `The ticket is empty.` With settlement `'Room'`, the reservation must be checked in → else `Choose an in-house guest to charge.` Ticket number = `counters.check` (seed 1043), then increment. Prepend the ticket. For a room settlement, also post a charge with dept `Bar` for outlet Bar, `Room service` for Room service, else `Restaurant`; desc `` `${outlet} · Check #${n} (${items} item|items)` ``; amount = net; `ref '#n'`. Log `POS / Posted to room` with `` `Check #${n} · ${naira(net)} net posted to Room ${room} (${guest})` ``, ref = res code. Otherwise `POS / Bill settled` with `` `Check #${n} · ${outlet}[ table ${t}] · paid by ${settlement}` ``, ref `#n`. |
| `startTask(id)` | Only from `todo`: set `in_progress`, `startedAt`. Log `Housekeeping / Cleaning started`, `` `Room ${n} · ${type}` ``. |
| `completeTask(id)` | Ignore if done. Set `done`, `doneAt`, and `startedAt` if missing. Room hk → `inspected` for an Inspection task, else `clean` (never overrides `ooo`). Log `Housekeeping / Inspection passed` or `Room cleaned`, `` `Room ${n} is now inspected and ready` `` or `` `... is now clean` ``. |
| `reportIssue(roomId, issue, blocksRoom)` | If blocking: hk `ooo`, `oooReason = issue`. Log `Maintenance / Room out of order` (blocking) or `Fault reported`, `` `Room ${n}: ${issue}` `` plus ` · room blocked from sale` when blocking. |
| `returnToService(roomId)` | hk `dirty`, clear `oooReason`. Append task `Departure clean` for `u-hk`, note `Back from maintenance — full clean before sale.`, id `t-${counters.id+1}`, and increment the id counter. Log `Maintenance / Returned to service`, `` `Room ${n} repaired · sent to housekeeping` ``. |
| `runNightAudit()` | If already done → `Night audit has already run for this business date.` For every checked-in reservation with `checkIn <= businessDate < checkOut` and no posting for `businessDate`, post a room night by `'system'`. Set `nightAuditDone: true`. **Does not advance the business date.** Log `System / Night audit closed`, `` `Business date ${date} closed · ${n} room charges posted` `` plus `` ` · ${k} arrivals not yet checked in` `` when there are any, ref = date. Returns `{ ok, posted }`. |
| `updateGuest(id, patch)` | Merge the patch. Log `Guests / Profile updated`, `` `${guest} · ${Object.keys(patch).join(', ')}` ``. |
| `setVip(id, vip)` | Log `Guests / Marked VIP` or `VIP removed`, detail = guest name. |
| `setBlacklist(id, reason \| null)` | Set `{reason, at, by: actor}` or clear it. Log `Guests / Guest blacklisted` (`` `${name} · ${reason}` ``) or `Blacklist removed`. |
| `mergeGuests(keepId, dropId)` | Move all of drop's reservations to keep. Remove drop. On keep: `stays` summed, preferences unioned, `vip` OR'ed, `company`, `idType` and `idNumber` take keep's value ?? drop's, notes joined with `\n` plus `` `Merged with duplicate profile (${drop.email}).` ``. Log `Guests / Profiles merged`, `` `${drop name} (${drop.email}) merged into ${keep name} · ${n} booking|bookings moved` ``. |
| `anonymiseGuest(id)` | firstName `Deleted`, lastName `` `guest ${id.toUpperCase()}` ``, phone and email `—`, clear the ID, empty preferences, clear notes, `marketing false`, `vip false`, `anonymised true`. Log `Guests / Personal data erased`, `` `${name}: contact details, ID and preferences removed on request (NDPA). Financial records kept for tax.` `` |
| `setBaseRate(typeId, rate)` | Rounded. Log `Rates / Base rate changed`, `` `${typeName}: ${naira(before)} → ${naira(rate)}` ``. |
| `setDayRules(typeIds, dates, rule)` | For each type × date key `TYPE\|date`: `price === null` deletes the price; a number sets it (rounded). `adjustPct` sets the price to `round500((existing price ?? baseRate) × (1 + pct/100))`. `stopSell` sets true or deletes. `minStay > 1` sets it, otherwise deletes. A rule with nothing left is removed. Log `Rates / Rates updated`, `` `${typeIds.join(', ')} · ${span} · ${parts}` `` where span is one date or `first – last` and parts come from: `price reset to standard`, `price ₦x`, `price +n%`, `closed to new bookings` / `reopened for sale`, `minimum stay n`. |
| `setWeekendUplift(v)` | Log `Rates / Weekend pricing`, `` `Friday and Saturday uplift set to ${round(v*100)}%` ``. |
| `addSeason(s)` | id `se${counters.id+1}` (increments the id counter). Log `Rates / Season added`, `` `${name} · ${start} – ${end} · +n%` ``. |
| `removeSeason(id)` | Log `Rates / Season removed`, detail = name. |
| `addPromo(p)` | Code trimmed and upper-cased, must match `/^[A-Z0-9]{4,16}$/` → else `Use 4–16 letters or numbers, no spaces.`; duplicate → `${code} already exists.` Prepend with `uses: 0`. Log `Rates / Promo code created`, `` `${code} · ${percent}% off room rate · valid until ${d MMM yyyy}` ``. |
| `togglePromo(code)` | Log `Rates / Promo paused` or `Promo activated`, detail = code. |
| `updateSettings(patch)` | Merge into `settings`, `applySettings`. Log `Settings / Property settings saved`, detail = changed keys except `managerPin`, plus ` · manager PIN changed` when the PIN changed. |
| `setPermission(route, role, allowed)` | Add or remove the role in `permissions[route]`. Log `Settings / Access granted` or `Access removed`, `` `${ROLE_LABEL[role]} · ${SCREEN_LABELS[route]}` ``. |
| `setVoidApproval(required)` | Log `Settings / Approval rule changed`: `Voids now need a manager PIN` or `Front desk can void charges without approval`. |

### 9.5 `useToasts` store (not persisted) and `toast` helper

`toasts: Toast[]` (`{id, tone: 'success'|'error'|'info', title, body?}`). `push` keeps at most 4 (`[...toasts.slice(-3), new]`) and auto-dismisses after 6.5 s for errors and 4.5 s otherwise. `dismiss(id)`. Export `toast.success(title, body?)`, `toast.error(...)` and `toast.info(...)`, callable from anywhere.

---

## 10. React hooks: `lib/hooks.ts` (verbatim)

```ts
'use client'

import { useMemo } from 'react'
import { ROOM_TYPES, USERS } from './config'
import { folioTotals } from './pricing'
import { pendingNights, useHotel, useSession } from './store'
import type { RateBook } from './rates'
import type { Guest, Reservation, Role, Room, RoomType } from './types'

export function useCurrentUser() {
  const userId = useSession((s) => s.userId)
  return USERS.find((u) => u.id === userId) ?? null
}

export const roomTypeOf = (id: string) => ROOM_TYPES.find((t) => t.id === id) as RoomType

export function useLookups() {
  const guests = useHotel((s) => s.guests)
  const rooms = useHotel((s) => s.rooms)
  return useMemo(() => {
    const guestMap = new Map(guests.map((g) => [g.id, g]))
    const roomMap = new Map(rooms.map((r) => [r.id, r]))
    return {
      guest: (id: string) => guestMap.get(id) as Guest,
      room: (id: string | null) => (id ? roomMap.get(id) : undefined) as Room | undefined,
      guestName: (id: string) => {
        const g = guestMap.get(id)
        return g ? `${g.firstName} ${g.lastName}` : 'Unknown guest'
      },
    }
  }, [guests, rooms])
}

export function useFolio(resId: string) {
  const allCharges = useHotel((s) => s.charges)
  const allPayments = useHotel((s) => s.payments)
  return useMemo(() => {
    const charges = allCharges.filter((c) => c.resId === resId).sort((a, b) => a.time.localeCompare(b.time))
    const payments = allPayments.filter((p) => p.resId === resId).sort((a, b) => a.time.localeCompare(b.time))
    return { charges, payments, totals: folioTotals(charges, payments) }
  }, [allCharges, allPayments, resId])
}

/** Balance per reservation, for list views. */
export function useBalances() {
  const charges = useHotel((s) => s.charges)
  const payments = useHotel((s) => s.payments)
  return useMemo(() => {
    const byRes = new Map<string, { charges: typeof charges; payments: typeof payments }>()
    for (const c of charges) {
      if (!byRes.has(c.resId)) byRes.set(c.resId, { charges: [], payments: [] })
      byRes.get(c.resId)!.charges.push(c)
    }
    for (const p of payments) {
      if (!byRes.has(p.resId)) byRes.set(p.resId, { charges: [], payments: [] })
      byRes.get(p.resId)!.payments.push(p)
    }
    return (resId: string) => {
      const entry = byRes.get(resId)
      return entry ? folioTotals(entry.charges, entry.payments) : folioTotals([], [])
    }
  }, [charges, payments])
}

export interface FrontDeskLists {
  arrivals: Reservation[]
  departures: Reservation[]
  inHouse: Reservation[]
  arrivalsPending: number
  departuresPending: number
}

export function useFrontDeskLists(): FrontDeskLists {
  const reservations = useHotel((s) => s.reservations)
  const today = useHotel((s) => s.businessDate)
  return useMemo(() => {
    const arrivals = reservations.filter(
      (r) => r.checkIn === today && (r.status === 'confirmed' || r.status === 'checked_in'),
    )
    const departures = reservations.filter(
      (r) => r.checkOut === today && (r.status === 'checked_in' || r.status === 'checked_out') && r.checkIn < today,
    )
    const inHouse = reservations.filter((r) => r.status === 'checked_in')
    return {
      arrivals,
      departures,
      inHouse,
      arrivalsPending: arrivals.filter((r) => r.status === 'confirmed').length,
      departuresPending: departures.filter((r) => r.status === 'checked_in').length,
    }
  }, [reservations, today])
}

export function usePendingRoomCharge(res: Reservation | undefined) {
  const today = useHotel((s) => s.businessDate)
  if (!res || res.status !== 'checked_in') return { nights: [] as string[], amount: 0 }
  const nights = pendingNights(res, today)
  return { nights, amount: nights.length * res.rate }
}

/** The live rate book: base rates, weekend uplift, seasons and per-day rules. */
export function useRateBook(): RateBook {
  const baseRates = useHotel((s) => s.baseRates)
  const weekendUplift = useHotel((s) => s.weekendUplift)
  const seasons = useHotel((s) => s.seasons)
  const dayRules = useHotel((s) => s.dayRules)
  return useMemo(() => ({ baseRates, weekendUplift, seasons, dayRules }), [baseRates, weekendUplift, seasons, dayRules])
}

/** Screen access per role, as configured in Settings. Managers always have full access. */
export function useCanAccess() {
  const permissions = useHotel((s) => s.permissions)
  return useMemo(
    () => (role: Role, path: string) => {
      if (role === 'manager') return true
      const key = Object.keys(permissions).find((prefix) => path === prefix || path.startsWith(`${prefix}/`))
      return key ? permissions[key].includes(role) : true
    },
    [permissions],
  )
}
```

Notes: `useFrontDeskLists` defines arrivals as stays with `checkIn === today` that are confirmed or checked in, and departures as stays with `checkOut === today` that are checked in or checked out **and** began before today. `useCanAccess` gives managers access to everything. Other roles match the first permission prefix (exact path or `prefix/…`); unknown paths are allowed.

---

## 11. App shell, routing, roles and permissions

### 11.1 Root layout and `StoreGate`

`app/layout.tsx` renders `<StoreGate>{children}</StoreGate><Toaster />` inside `<body>`.

`StoreGate` (client):
1. On mount, `await useHotel.persist.rehydrate()`, then `await useSession.persist.rehydrate()`, then `useHotel.getState().ensureFresh()`, then set ready (guard against unmount with a `cancelled` flag).
2. Listen for `window` `storage` events. When `e.key === STORAGE_KEY`, call `useHotel.persist.rehydrate()`. This is the cross-window live sync.
3. Until ready, render a full-screen centred splash: the hotel name (`font-serif text-2xl text-brand`) and, below it, `Loading property data` (`mt-2 text-xs tracking-wide text-ink-3 uppercase animate-pulse-soft`). Nothing date- or storage-dependent renders on the server.

### 11.2 Routes

| Path | Who | Notes |
|---|---|---|
| `/` | anyone | redirects to `/login` |
| `/login` | anyone | role picker; no shell |
| `/book` | anyone (no sign-in) | guest booking website; no shell |
| `/dashboard` `/front-desk` `/folio/[id]` `/reservations` `/guests` `/guests/[id]` `/housekeeping` `/pos` `/reports` `/rates` `/audit` `/settings` `/inventory` `/channels` `/events` | signed-in staff | inside `(staff)` with `StaffShell` and the role guard |

### 11.3 Default screen access (`ROUTE_ACCESS`, editable at runtime in Settings)

| Screen (label from `SCREEN_LABELS`) | manager | frontdesk | housekeeping | restaurant |
|---|---|---|---|---|
| Dashboard | ✓ | ✓ | | |
| Front desk | ✓ | ✓ | | |
| Guest bills (folios) | ✓ | ✓ | | |
| Reservations calendar | ✓ | ✓ | | |
| Guest profiles | ✓ | ✓ | | |
| Housekeeping | ✓ | ✓ | ✓ | |
| Restaurant & bar till | ✓ | | | ✓ |
| Reports, Rooms & rates, Audit log, Settings, Inventory (Phase 2), Channel manager (Phase 3), Events & banquets (Phase 3) | ✓ | | | |

Managers always have full access, whatever `permissions` says. Role-specific actions inside screens: only managers see **Run night audit**, the **Reports** and **Audit log** links on the dashboard, **Blacklist** / **Remove from blacklist** and **Erase personal data** on guest profiles, and **Return to service** for OOO rooms. Managers void charges without a PIN, and can book blacklisted guests with a logged warning.

### 11.4 `StaffShell` (`components/staff-shell.tsx`)

- If there is no session user, `router.replace('/login')` in an effect and render `null`.
- Layout: `flex min-h-screen flex-1`. Desktop sidebar `aside` `sticky top-0 hidden h-screen w-[232px] shrink-0 border-r border-line bg-surface lg:block`. Main column has the `Topbar` and `<main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">`.
- **Role guard:** if `!canAccess(user.role, pathname)`, render a card instead of the children: `mx-auto mt-16 max-w-md rounded-card border border-line bg-surface p-8 text-center`, `ShieldAlert` icon, title `Not available for your role`, body `` `${ROLE_LABEL[role]} staff don't have access to this screen. Access is set per role by the general manager.` ``, and a primary button `Go to my workspace` linking to `ROLE_HOME[role]`.
- **Mobile:** below `lg`, a hamburger (`Menu`, `aria-label="Open menu"`) opens a drawer: overlay `bg-black/30`, a 260px panel with a close `X` (`aria-label="Close menu"`), and the same sidebar. It closes on route change.

**Sidebar contents:**
1. Brand block: an 8×8 `bg-brand` rounded monogram showing `HOTEL.codePrefix` in italic serif cream (`text-[#e9d9b8]`), then `HOTEL.shortName` (serif 16px) and `Property management` (11px ink-3). It subscribes to `settings` so it re-renders when the name changes.
2. Navigation groups (items filtered by `canAccess`; a group with no visible items is hidden):
   - **Operations:** Dashboard (`LayoutGrid`) `/dashboard`, Front desk (`ConciergeBell`) `/front-desk`, Reservations (`CalendarRange`) `/reservations`, Guests (`Users`) `/guests`, Housekeeping (`BedDouble`) `/housekeeping`, Restaurant & bar (`UtensilsCrossed`) `/pos`
   - **Management:** Reports (`BarChart3`), Rooms & rates (`Tags`) `/rates`, Audit log (`ScrollText`) `/audit`, Settings (`Settings`)
   - **Later phases:** Inventory (`Package`, chip `P2`), Channel manager (`Network`, `P3`) `/channels`, Events & banquets (`PartyPopper`, `P3`) `/events`
   - Items are `flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px]`. Active: `bg-brand-soft font-medium text-brand`, icon stroke 2.2 (else 1.8). Active when the path equals or starts with `href/`. **`/front-desk` is also active on `/folio/*`**. Phase chip: `ml-auto rounded bg-[#efede8] px-1 text-[10px] font-semibold text-ink-3`.
   - **Guest-facing** group (manager and frontdesk only): plain `<a href="/book" target="_blank">Booking website</a>` with an `ArrowUpRight` icon.
3. Footer: avatar, name and title, a `LogOut` button (`title="Switch user"`, which logs out and pushes `/login`), and `Reset demo data` (`RotateCcw`), which opens a small modal: title `Reset demo data?`, description `Restores every room, booking, bill and log entry to the starting state. Use it between rehearsals.`, body `Other open tabs pick up the reset automatically.`, buttons `Keep current data` and primary `Reset`. On reset it calls `reset()` and shows the toast `Demo data reset` / `All screens are back to the starting state.`

**Topbar** (`no-print sticky top-0 z-30 flex h-13 items-center gap-3 border-b border-line bg-canvas/90 backdrop-blur`): the business date (`EEE d MMM` on mobile, `EEEE d MMMM yyyy` from `sm`) and a live clock `HH:mm` in `en-GB` (ticks every 30 s, `sm+`). On the right (`md+`): `Night audit` label, a badge `Open` (neutral dot) or `Closed` (ok dot), a vertical divider, then always the brass badge `Prototype · sample data`.

---

## 12. Shared components

### 12.1 `Modal` (`components/modal.tsx`)

Props `{open, onClose, title, description?, children, footer?, size='md' ('sm'|'md'|'lg'|'xl' → max-w-md / xl / 3xl / 5xl), side=false}`. Rendered via `createPortal` into `document.body`, and only when `open`. Overlay `fixed inset-0 bg-[#1b1a17]/35` closes on click. **Escape** closes (keep `onClose` in a ref). It locks body scroll while open and focuses the panel (`tabIndex=-1`, `role="dialog" aria-modal="true"`). Centred mode: `items-start justify-center overflow-y-auto p-4 sm:p-8`, panel `my-auto rounded-xl border`. `side` mode is a right slide-over: `h-full max-w-lg border-l`, scrollable body. Header: title `text-[15px] font-semibold`, description `text-[13px] text-ink-3`, close `X` (`aria-label="Close"`). Body `px-5 py-4`. Footer `flex flex-wrap items-center justify-end gap-2 border-t border-line bg-sunken px-5 py-3 rounded-b-xl`. Shadow `shadow-[0_24px_60px_-20px_rgba(27,26,23,0.35)]`.

### 12.2 `Toaster`

Fixed bottom-right (`right-4 bottom-4 z-[60] w-[min(380px,calc(100vw-2rem))]`), `aria-live="polite"`, `no-print`. Each toast: `animate-toast` card with an icon (`CircleCheck` ok / `CircleAlert` danger / `Info` info), title `text-[13px] font-medium`, optional body `text-xs text-ink-2`, and a dismiss `X` (`aria-label="Dismiss"`). Error toasts have the border `border-danger/30`.

### 12.3 Status helpers (`components/status.tsx`)

- `RoomStateBadge {state, short?}`: dot badge with `ROOM_STATE_META` label (or short label) and tone.
- `ResStatusBadge`: confirmed → `Confirmed` (neutral), checked_in → `In house` (brand), checked_out → `Checked out` (neutral), cancelled → `Cancelled` (danger).
- `SourceLabel`: `text-xs font-medium` coloured per source: Website brand, Phone and Walk-in ink-2, Booking.com `#1f4f9e`, Expedia `#7a5a00`, Corporate brass.
- `VipMark`: brass pill with a `Crown` icon and `VIP` (`title="VIP guest"`).
- The blacklist pill used inline: `rounded bg-danger-soft px-1 text-[10.5px] font-semibold text-danger` reading `BLACKLISTED` (guest list: `BLACKLIST` with a `Ban` icon and the reason as the title).

### 12.4 Charts (`components/charts.tsx`, recharts v3)

`SERIES = ['#2a78d6', '#eb6834', '#1baf7a']` (Rooms, F&B, Other). Grid colour `#ebe8e1`, axis tick `{fontSize: 11, fill: '#8a867b'}`.
- `ChartLegend {items}`: small square swatches.
- Tooltip card: `min-w-44 rounded-md border bg-surface px-3 py-2 text-xs` with a title, rows (swatch, label, value right-aligned `num`) and an optional bold footer row.
- `RevenueChart {data: {date, rooms, fnb, other}[], height=240}`: stacked `BarChart`, `barCategoryGap="22%"`, no vertical grid, x-ticks `d MMM` (`minTickGap 24`), y-ticks `nairaCompact` (width 52). Bars have a white 1px stroke, `maxBarSize 24`; only the top (Other) bar gets `radius [4,4,0,0]`. Cursor `rgba(30,74,65,0.05)`. Tooltip title `EEEE d MMM`, rows Rooms / Food & beverage / Other, footer Total.
- `TrendChart {data: {date,value}[], format, label, color=SERIES[0], height=200, domain?}`: `AreaChart`, monotone, stroke width 2, gradient wash 0.14 → 0.02 opacity (gradient id `` `wash-${label.replace(/\W/g, '')}` ``), active dot r 4 with a white stroke.
- `RankedBars {data: {label,value}[], color, format=naira}`: plain HTML, not SVG. Grid `[112px_1fr]`, bar width `calc((100% - 132px) * value/max)`, value plus `· n%` share at the tip, `title` tooltip `label: ₦x (y.y%)`.

### 12.5 `RoomVisual {typeId, className?}`

Tries `<img src="/rooms/{std|dlx|exs}.jpg">` (object-cover). On error it falls back to an inline SVG illustration (viewBox 400×240, `preserveAspectRatio="xMidYMid slice"`): wall colour per type (STD `#ebe5da`, DLX `#e4e6de`, EXS `#dfe6e3`), floor, a window (city skyline for STD, lagoon water for DLX/EXS, wider for EXS), a lamp and side table, a bed with a brand-green throw (an extra cushion for DLX/EXS), and a sofa for EXS. `aria-hidden`.

### 12.6 `SignaturePad {onChange, height=140}`

A canvas scaled by `devicePixelRatio`, line width 2, round caps, ink `#1b1a17`, `touchAction: none`. Pointer events with pointer capture. On pointer up or leave after drawing, it emits a PNG data URL. A dashed baseline is drawn near the bottom, with the placeholder `Guest signs here` while empty. The `Clear signature` link emits `''`.

### 12.7 `PreviewBanner {phase, weeks, children}`

Info-tinted bar (`border-info/20 bg-info-soft text-info`) with an `Eye` icon, the bold line `Preview · Phase {phase} module, delivered in weeks {weeks}`, and body text in `#2b4f7a`.

---

## 13. Shared flows

### 13.1 New reservation modal (`NewReservationModal {open, onClose, defaults?: {roomId?, checkIn?, walkIn?}, onCreated?(res, checkInNow)}`)

It renders nothing when closed. When open it mounts the form keyed by `JSON.stringify(defaults)`, so state resets each time. Size `xl`.

- Title `New reservation` / `Walk-in guest`. Description `Phone, email or corporate booking. Availability is checked as you type.` / `Register the guest, assign a room and check them in straight away.`
- **Guest section** with a Segmented control `New guest` | `Returning guest` (switching clears the selection).
  - Returning: a search input (`Search by name, phone, email or company`, autofocus) filters on name, phone, email and company. It shows the first 6 matches (the first 6 guests when the query is empty) as a list: name, VIP mark, BLACKLISTED pill, company or phone, `n stays`, and a check icon on the selected one. With no match: `No guest found. Switch to “New guest”.` (curly quotes). After submit with nothing selected: `Select a guest profile.`
  - New: First name, Last name, `Phone (WhatsApp)` (placeholder `+234 …`), Email (`Optional`) and Nationality (default `Nigerian`). The first three are required (error `Required`, shown after a submit attempt).
- **Stay section:** Check-in date (`min` today, disabled for walk-ins; changing it pushes check-out to the next day if needed), Check-out (`min` check-in + 1, hint `n nights`), Adults 1–3, Children 0–2. Then Room type (options `` `${name} · from ${naira(baseRate)}` ``), Room (first option `Assign later`, or `Select a room` for walk-ins), and Rate plan (the 3 plans). Each room option label is the number plus ` — out of order` / `` ` — booked (${surname of clashing guest})` `` / ` — free, being cleaned` (dirty) / ` — free`. The Room hint when unassigned: `` `${typeLeft} ${type.name} room|rooms free — assign later` ``.
- **Defaults:** check-in = `defaults.checkIn` if it is ≥ today, else today. Check-out = check-in + 1 night for walk-ins, + 2 otherwise. Type and room come from the preset room. Source is `Walk-in` (locked) for walk-ins, else `Phone`. ETA `15:00` (empty for walk-ins). Pay method `Cash`. Plan `Room only`.
- **Pricing:** `quoteStay(rateBook, type, in, out, plan)`. The reservation rate is `stay.average`; the quote is `withTaxes(stay.net)`.
- **Blocker** (red panel, `CircleAlert` icon, heading `Double booking prevented` when there is a room clash, else `Cannot book`), checked in this order: nights < 1 → `Check-out must be at least one night after check-in.`; selected room OOO → `` `Room ${n} is out of order (${reason}).` ``; clash → `` `Room ${n} is already booked for ${guest} from ${d MMM} to ${d MMM}. Choose another room or change the dates.` ``; no room selected and none of the type left → `` `No ${type} rooms left for these dates.` ``; returning guest blacklisted and user not a manager → `` `${First Last} is on the blacklist: ${reason}. Only a manager can accept this booking.` ``
- With no blocker and nights > 0, a green line: `` `Room ${n} is free for ${d MMM} – ${d MMM}.` `` or `` `${type} available for these dates.` ``
- **Warnings** (amber, stackable): manager booking a blacklisted guest → `` `Blacklisted guest: ${reason}. Booking as a manager override, which is logged.` ``; closed dates → `` `${type} is closed to new bookings on ${dates}. Staff can still book, but online channels can't.` ``; min stay → `` `Minimum stay of ${n} nights applies from ${d MMM}. Online channels would refuse this booking.` ``
- **Booking details section:** Source select (all 6 sources), Expected arrival (`time`, hidden for walk-ins), Notes (one-row textarea, placeholder `Requests, billing instructions…`).
- **Price aside** (`bg-sunken`): `` `${naira(rate)} × n nights` `` or, when nightly prices vary, `` `n nights · avg ${naira(rate)}` `` plus a per-night breakdown (`EEE d MMM`, with ` · {season name}` or ` · weekend`, and ` · special rate`), `Service charge 10%`, `VAT 7.5%`, `Total`. Then `Deposit received` (input placeholder `₦0` plus a `Full` button that fills the total; hint `Leave empty if unpaid` or `` `Balance at check-out: ${naira(...)}` ``). When the deposit is > 0, show Method (Cash, Card, Bank transfer, Mobile money) and, for non-cash methods, Reference (`Transfer or POS ref.`).
- **Footer:** left text `` `n nights · ₦total incl. service charge and VAT` ``. Buttons: `Cancel`. If walk-in or check-in is today: `Save booking` (not for walk-ins) plus primary `Save and check in` (disabled without a room). Otherwise primary `Create reservation`. Buttons disable after a failed submit while invalid.
- **On submit:** call `createReservation`. On error, toast `Booking not saved` with the error. On success, toast `` `Reservation ${code} created` `` with body `Confirmation sent by email and WhatsApp (simulated in this prototype).` when an email exists. Call `onCreated(res, checkInNow)` (callers open the Check-in modal when `checkInNow`) and close.

### 13.2 Reservation drawer (`ReservationDrawer {resId, onClose}`), a right slide-over

- Title: guest name, VIP mark, `BLACKLISTED` pill. Description: code · `ResStatusBadge`.
- **Stay** (`KeyValue` list): Dates (`EEE d MMM – EEE d MMM · n nights`), Room (or `Not assigned` in warn), Room type, Rate plan (`plan · ₦x/night`), Guests (`n adults, n children`), Source, Expected arrival (confirmed only), Booked (`d MMM, HH:mm by {actor}`), Checked in, Checked out, Cancellation. Notes appear in a brass panel.
- **Guest:** heading with a `Full profile` link to `/guests/{id}`. Phone as a `tel:` link with a `Phone` icon, Email with a `Mail` icon, Nationality, Company, Previous stays, `ID on file` (`{type} · ···{last4}`), and preference chips.
- **Billing:** confirmed → `Stay total (incl. taxes)` (`stayQuote(rate, nights).total`), `Paid`, `Due on arrival` (max 0). Otherwise → `Charges to date (incl. taxes)`, `Paid`, `Balance`.
- **Footer:** ghost red `Cancel booking` (confirmed only, aligned left), `Open folio` (`Receipt` icon, when not confirmed or when payments exist) linking to `/folio/{id}`, and primary `Check in` (confirmed and arriving today), which opens the check-in modal (the drawer hides while it is open and closes when check-in completes).
- **Cancel modal** (sm): title `Cancel {code}?`, description `{guest} · arriving EEE d MMM`. Reason select: `Guest changed travel plans`, `Duplicate booking`, `Found cheaper rate`, `No payment received`, `Other`. Policy box: `Cancellation policy` / `Free until 48 hours before arrival. After that, one night (₦rate) is charged.` / `Fee applies: ₦x` or `No fee applies.` The fee applies when `nightsBetween(today, checkIn) < 2`, and the fee is one night's `rate`. Buttons `Keep booking` and danger `Cancel booking`. Toast `{code} cancelled` with `Late cancellation fee of ₦x posted to the folio.` or `No cancellation fee. The room is back on sale.`

### 13.3 Check-in modal (`CheckInModal {resId, onClose, onDone?}`), size lg, three steps

Title `Check in · {First Last}` plus a VIP mark. Description `{code} · {type} · EEE d MMM – EEE d MMM · n nights`. A stepper shows `Guest & ID` → `Room` → `Payment & signature` (numbered circles; completed steps get a check on brand green).

1. **Guest & ID:** Phone and Email read-only (`bg-sunken`). `ID document` select: `International passport`, `NIN slip`, `Driver's licence`, `Voter's card`, `Company ID`, `Passport`, defaulting to the guest's existing type, else International passport. `ID number` prefilled; it must be ≥ 4 characters (error `Enter the document number`, placeholder `e.g. A12345678`). `ID scan` file picker (`accept="image/*" capture="environment"`) shows a thumbnail via `URL.createObjectURL`, text `Upload or photograph ID` / `JPG or PNG · uses the tablet camera on mobile`, and after upload the file name / `Stored encrypted against the guest profile`. Side panel: Source, Guests, Previous stays, Company, and `Preferences & notes` (the reservation notes in brass).
2. **Room:** text `Free rooms for the whole stay · {type}. Rooms that are clean and inspected are listed first.` and a `Show upgrades` checkbox (all types when ticked). A grid of free rooms (`freeRooms`, ignoring this booking) sorted inspected → clean → dirty, then by number. Each card shows the number, an `Upgrade` brass badge when the type differs, `{type} · Floor n`, and an `Inspected` / `Clean` / `Being cleaned` badge. The booked room is preselected. If the chosen room is not ready, show the warning `Room {n} hasn't been released by housekeeping yet. You can still check the guest in. Their key will work once the room is marked clean.` Error `Select a room.`
3. **Payment & signature:** `Stay charges` box: `Room {n} · ₦rate × nights`, `Service charge and VAT`, `Stay total`, `Already paid` (green, negative), `Expected balance`. `Collect now` (prefilled with the expected balance when you leave step 2; hint `Deposit or full prepayment`), Method (Card default, Cash, Bank transfer, Mobile money), and Reference for non-cash (`POS approval code or transfer reference`). `Registration card`: SignaturePad (error `Guest signature required.`) and a policy checkbox `Guest accepts hotel policies: check-out by {HOTEL.checkOutTime}, no smoking in rooms, and incidental charges settled on departure.` (error `Confirm the guest has accepted the policies.`).

Footer: `Back` (left, from step 2 on), `Cancel`, then `Continue` or primary `Complete check-in`. Validation errors show only after a Continue or Complete attempt. On success, toast `{First Last} checked in to Room {n}` with body `2 key cards encoded · welcome message sent on WhatsApp (simulated)` (or `1 key card` when adults ≤ 1). On error, toast `Check-in failed`.

### 13.4 Folio (`/folio/[id]` → `FolioView`)

- If not found: a Panel with EmptyState `Folio not found` / `This reservation doesn't exist, or the demo data was reset.` and a button `Back to front desk`.
- Back link `← Front desk`. Header: guest name (22px), VIP mark, status badge. Subline `Folio {code} · Room {n} · {type} · EEE d MMM – EEE d MMM (n nights)`. Actions: `Invoice` (checked out) or `Pro-forma` (`FileText`); `Add charge` (`Plus`) and `Take payment` (`Wallet`) unless checked out or cancelled; primary `Check out` (`LogOut`) when in house.
- Info banner when in house with pending nights: `{n room nights} ({₦x} before taxes) will be posted automatically at check-out.`
- **Ledger** panel (subtitle `Charges are shown net. Service charge and VAT are calculated on the total.`): charges and payments merged and sorted by time. Columns: Date, Description, Posted by, Charge, Payment, and an action column. Charge rows: desc plus a dept subline. Voided rows are struck through and greyed, with ` · Voided: {reason} · approved by {actor}` in red. A hover-revealed `Ban` button (`title="Void charge"`) appears on non-void charges unless the stay is checked out. Payment rows are tinted `bg-ok-soft/40`: `Payment · {method}`, `Ref. {ref}`, amount in green. Empty: `No charges yet` / `Room charges are posted every night by the night audit. Restaurant and bar bills appear here when posted to the room.`
- **Summary** panel: Charges (net), `Service charge 10%`, `VAT 7.5%`, Total, Payments (negative), and `Pending room charges (incl. taxes)` when in house. Bottom band: `Due at check-out` (in house; projected = `withTaxes(net + pending.amount).total − paid`) or `Balance`, in red on a danger tint when > 0, else green. On credit: `Credit of ₦x to refund or carry forward.`
- **Guest** panel: Phone, Email, `Bill to` (company), Source, Rate (`₦x · plan`), Checked in, and the registration signature image.
- **Add charge modal:** title `Post a charge`, description `Amounts are net. Service charge and VAT are added on the folio.` Department select: Restaurant, Bar, Room service, Laundry (default), Minibar, Transport, Other. Description placeholder `e.g. 3 shirts, 1 suit (express)` for Laundry, else `Description`; an empty description defaults to the dept name. `Amount (₦, net)`. Button `Post charge`. Toast `Charge posted` / `{dept} · ₦x`.
- **Take payment modal** (split payments): description `Balance due ₦x. Split across methods if the guest pays in parts.` Rows of [Method | `Amount (₦)` | Reference | remove ×]. Methods: Cash, Card, Bank transfer, Mobile money, plus `City ledger` **only when the guest has a company**. The first row is Card with the suggested amount. `+ Split payment` adds a Cash row with the remaining amount. Reference placeholder: `Optional` (cash), the company name (city ledger), else `Approval / transfer ref.` Footer status: `₦x left to allocate` / `₦x over balance (credit)` / `Balance fully covered` (green). Primary `Record ₦x`. Toast `Payment of ₦x received` with body `Card ₦a + Cash ₦b` or `By {method}. Receipt sent to the guest.` City-ledger note: `City ledger moves the balance to {company}'s account for monthly invoicing.`
- **Void modal:** title `Void charge`, description `{desc} · ₦x · posted d MMM HH:mm`. Reason: `Posted to wrong room`, `Duplicate posting`, `Guest dispute — goodwill`, `Item not served`, `Price error`. Self-approved if the user is a manager **or** `voidNeedsApproval` is off: note `You are signed in as a manager, so no second approval is needed.` or `Manager approval for voids is switched off in Settings.` followed by ` The void is recorded in the audit log under your name.` Otherwise a PIN box: `Voids need a manager's approval. Ask the duty manager to enter their PIN.`, `Manager PIN` (password, numeric, maxLength 4, `w-32 tracking-[0.3em]`, hint `Demo PIN: {HOTEL.managerPin}`), wrong-PIN error `Incorrect manager PIN. The charge was not voided.` Button `Void charge` or `Approve and void` (danger). `approvedBy` = the user's id when self-approved, else `'u-gm'`. Toast `Charge voided` / `{desc} · ₦x`.
- **Check-out modal** (sm): title `Check out Room {n}`. If due > 0: red panel `Outstanding balance of ₦x` / `The guest can't be checked out until the folio is settled. Take payment, or move it to the company account if this is a corporate guest.` with buttons `Close` and primary `Take payment` (switches to the payment modal). Else: `The folio is settled. Checking out will:` with bullets `Post the remaining n room nights` (if any), `Issue the final invoice and email it to {email}`, `Mark Room {n} as dirty and send a cleaning task to housekeeping`, and buttons `Cancel` and primary `Confirm check-out`. On success, toast `{guest} checked out` / `Invoice {no} emailed · Room {n} sent to housekeeping`, then open the invoice modal. Closing the invoice of a checked-out stay navigates to `/front-desk`. On failure, toast `Check-out blocked`.
- **Invoice modal** (lg): title `Invoice {no}` / `Pro-forma invoice`, description `Final invoice issued at check-out.` / `Running bill to date. The final invoice is issued at check-out.` The body is a white `.print-area` sheet: hotel name (serif 24px brand), address, `phone · email`, `TIN {tin} · {rcNumber}`; right side a label `Tax invoice` / `Pro-forma` (rendered uppercase by CSS: `text-[11px] font-semibold tracking-[0.12em] text-ink-3 uppercase`), invoice number (or booking code), and date (`d MMMM yyyy`, the check-out date or today). `Billed to` (name, company, email, phone) and `Stay` (`Room n · type`, `d MMM yyyy – d MMM yyyy · n nights`, `Booking {code}`). A lines table (non-void charges: Date, Description, Amount). Totals block (w-64, right): Subtotal, Service charge 10%, VAT 7.5%, Total (bold), one `Paid · {method}` row per payment, then `Balance` (max 0) under a dark rule. Footer: `Bank transfer: {bank} · {account} · {accountName}` and an italic serif `Thank you for staying with us.` Final invoices also get a `Paid in full` ok badge. Buttons: `Print or save PDF` (`window.print()`) and primary `Email to guest` (toast `Invoice sent` / `Emailed to {email} (simulated)`).

### 13.5 Guest profile (`/guests/[id]` → `GuestProfile`)

- Not found: EmptyState `Guest not found` / `This profile was merged into another one, or the demo data was reset.` and a button `All guests`.
- Back link `← Guests`. Header: large avatar (initials, brass when VIP), name, VIP mark, `Blacklisted` danger badge, `In house · Room n` brand badge, `Personal data erased` badge. Subline `{nationality}[ · company] · n stays[ · last stayed d MMM yyyy]`.
- Actions (hidden when anonymised): `Edit` (`Pencil`); `Mark VIP` / `Remove VIP` (`Crown`; toast `{First} marked as VIP` / `Front desk and housekeeping now see the VIP flag.`, or `VIP flag removed`); managers only: `Remove from blacklist` (`ShieldCheck`; toast `Removed from blacklist`) or ghost red `Blacklist` (`Ban`).
- Blacklist banner (danger): `Do not accept bookings without a manager's approval` / `{reason} · added by {actor} on d MMM yyyy`.
- Duplicate banner (warn, `TriangleAlert`): `Possible duplicate profile: {name} · {email} · {phone}` with the button `Review and merge` (`GitMerge`).
- Stat tiles (5): `Stays` (hint `n from earlier records` or `All in this system`), `Nights on record`, `Spend on record` (hint `Incl. service charge and VAT`), `Average per night` (spend/nights or `—`), `Books mostly via`.
- **Stay history** table (subtitle `n bookings`, newest first): Booking code. It links to the folio, except confirmed and cancelled stays, which open the reservation drawer. Then Dates (`d MMM yyyy – d MMM` plus nights), Room plus type, Source, Status, and Total (`stayQuote` total for confirmed, folio total otherwise, `—` for cancelled). Empty: `No bookings in this system yet`, with `n earlier stays imported from the old records.` when applicable.
- **Contact** panel: Phone, Email, Nationality, Company, `ID on file` (masked) or `Taken at check-in`.
- **Preferences** panel (subtitle `Shown to the front desk and housekeeping`): removable chips (`aria-label="Remove {p}"`), `None recorded yet.`, plus an input (`e.g. Feather-free pillows`) and a `+` button. Enter also adds; duplicates are ignored.
- **Internal notes** (subtitle `Staff only. Never shown to the guest.`): a 3-row textarea (`Anything the next shift should know`) and `Save notes` (enabled when changed; toast `Notes saved`).
- **Privacy and consent** (subtitle `Nigeria Data Protection Act (NDPA)`): checkbox `Agreed to receive offers by email and WhatsApp` (toasts `Marketing consent recorded` / `Guest unsubscribed from marketing`). `Export guest data` (`Download`) downloads `guest-data-{lastname lower}-{id}.json` = `{ exportedAt, profile, bookings, charges, payments }`, with toast `Guest data exported` / `Everything held about this guest, as a JSON file for a subject access request.` For managers on non-anonymised profiles, a red ghost button `Erase personal data` (`Trash2`).
- **Edit modal** (`Edit guest details`): First name, Last name, Phone (WhatsApp), Email, Nationality, `Company (bill-to account)`. Only changed fields are patched (an empty company becomes undefined). Save is disabled without first name, last name and phone. Toast `Profile updated`.
- **Blacklist modal** (sm): `Blacklist {name}?` / `Front desk will be warned, and only a manager can accept future bookings.` A reason field (hint `Be factual. The guest can request to see this under the NDPA.`, placeholder `e.g. Damaged room furniture, ₦80,000 unpaid (Room 204, 12 Sep)`) needs ≥ 10 characters. Danger `Blacklist guest`. Toast `{name} blacklisted`.
- **Merge modal** (lg): `Merge duplicate profiles` / `Choose the profile to keep. Bookings, stays and preferences from the other are moved onto it, and the other profile is removed.` Two selectable cards (`Keep this profile` / `Merge away`) comparing Email, Phone, Company, VIP, Earlier stays, Bookings here and Preferences. The default keep is the profile with the higher `stays + (vip ? 10 : 0)` (ties go to the current page's guest). Primary `Merge into selected profile`. Toast `Profiles merged` / `n bookings moved. Logged in the audit trail.`
- **Erase modal** (sm): `Erase personal data` / `Right-to-erasure request for {name}`. If the guest has a confirmed or in-house stay: `This guest has an upcoming or current stay. Erase their data after they check out.` (button disabled). Else the text `Removes name, phone, email, ID, preferences and notes. Invoices, payments and the audit trail are kept anonymously, as tax law requires.` and a field `Type "{lastName}" to confirm` (case-insensitive). Danger `Erase permanently`. Toast `Personal data erased` / `Invoices and payments are kept for tax records.`

---

## 14. Screens

### 14.1 `/login`: role picker

Two-column grid at `lg` (`minmax(0,5fr)` and `minmax(0,6fr)`).
- **Left hero** (lg only): `bg-brand` with cream text `#efe7d8`, 9 concentric circles at 7% opacity in the bottom-right corner, a top logo block (bordered monogram, serif name, tagline), the serif headline `One system for every desk in the hotel.` (34px), the paragraph `Reservations, front desk, housekeeping, billing and the restaurant share one live record. A change made at one desk shows up at the others straight away.`, and three live stats separated by a top border: `Occupancy tonight` (occupied tonight ÷ non-OOO rooms, %), `Arrivals` (confirmed arriving today) and `Departures` (checked-in leaving today).
- **Right:** a mobile-only name and tagline, `Business date · EEE d MMM yyyy` (uppercase eyebrow), h1 `Sign in to your workspace`, the text `Choose a staff profile. Each role sees only the screens it is allowed to use.`, and a bordered list of the 4 users (avatar lg, brass for the manager; name, title and a scope line; an arrow that nudges right on hover). Scope lines: manager `Everything, including reports, audit log and approvals`, frontdesk `Reservations, check-in and check-out, guest bills`, housekeeping `Room-status board and cleaning tasks (phone view)`, restaurant `Restaurant and bar till, post to room`. Clicking calls `login(id)` and pushes `ROLE_HOME[role]`. Footer: `Prototype · no passwords · sample data` and a link `Guest booking site ↗` to `/book`.

### 14.2 `/dashboard`

- Header `Good morning|afternoon|evening, {first name}` (by local hour: < 12, < 17, else evening). Description `{HOTEL.name} · EEEE d MMMM yyyy`. A manager-only `Run night audit` button (`MoonStar`), which becomes `Night audit closed` and is disabled when done.
- **5 stat tiles** (`grid-cols-2 lg:grid-cols-5`):
  - `Occupancy tonight`: `occupiedOn(today) / sellable` as %. The sub line shows a delta in points versus the same day last week (`history` at today−7, `roomsSold/23`): `▲ n` green or `▼ n` red, then `pts vs last week · x of y rooms`.
  - `Arrivals`: pending count, `{arrived} of {total} checked in`, links to `/front-desk`.
  - `Departures`: pending count, `{out} of {total} checked out`, links to `/front-desk`.
  - `ADR tonight`: sum of `rate` for confirmed or in-house stays covering tonight ÷ rooms sold, compact. Sub `Room revenue ₦…`.
  - `Posted today`: net sum of today's non-void charges, compact. Sub `n charges · net of tax`.
- **Revenue · last 30 days** panel (subtitle `{₦total} net · closed days up to last night's audit`, manager link `Reports`): legend plus `RevenueChart` (height 250) from `history`.
- **Needs attention** panel (subtitle `n items`, scrollable max-h 318px). Items in order: departures still in house with a positive balance (danger, `Receipt`, `{name} (Room n) departs today owing ₦x` → folio); for each confirmed arrival: VIP → brass `Crown` `VIP arrival: {name}, ETA {eta}[ · Room n ready|not ready]` → `/front-desk`; no room → warn `BedDouble` `{name} arrives today with no room assigned` → `/reservations`; room not ready → warn `Room n not ready for {name} (ETA x)` → `/housekeeping`. Then OOO rooms (neutral `Wrench`, `Room n out of order: {reason}` → `/housekeeping`) and the 3 `STOCK_ALERTS` (neutral `Package`, `Low stock: {item} — {onHand} {unit} in {store} (par {par})`, no link). Linked rows show an arrow on the right.
- **Arrivals today** panel (link `Front desk`): sorted by ETA. Time column (check-in time if in, else ETA), name and VIP mark, room number (or `No room`), and a badge `In` / `Ready` / `Not ready`.
- **Rooms right now** (subtitle `{24} rooms · {n} sellable`): a segmented proportion bar of the 6 room states (occupied `bg-info`, service due `bg-info/50`, clean `bg-ok`, inspected `bg-brand`, dirty `#c98a12`, OOO `bg-danger`), then a list of state badges with counts.
- **Recent activity** (manager link `Audit log`): the last 7 audit entries with avatar (`SY` neutral for non-users), action, `HH:mm`, and `{actor} · {detail}` (truncated).
- **Night audit modal** (sm): `Run night audit` / `Closes business date EEE d MMM yyyy`. Numbered list: `Post tonight's room charge to n in-house folios (₦x net)`, `Flag n arrivals not yet checked in as possible no-shows`, `Lock today's figures for the daily revenue report`. Warning when arrivals are pending: `In a live hotel this runs after midnight. In the demo you can run it at any time.` Buttons `Cancel` and primary `Run audit`. Toast `Night audit closed` / `n room charges posted to guest folios.`, or an error toast `Night audit`.

### 14.3 `/front-desk`

- Header `Front desk`. Description `{EEEE d MMMM} · check-in from 14:00, check-out by 12:00` (**hard-coded times**). Actions: search (`Guest, booking or room`, w-56), `Reservation` (`Plus`, opens the new reservation modal), and primary `Walk-in` (`UserPlus`, walk-in mode).
- Summary strip (5): `Arrivals` `{arrived} / {total}` (`n still to arrive`), `Departures` `{out} / {total}` (`n still to check out`), `In house` count (`n guests` = adults + children), `Rooms ready` (vacant and ready; `Vacant, clean or inspected`), `Rooms dirty` (vacant and dirty; `Vacant, waiting for housekeeping`, amber when > 0).
- Tabs: `Arrivals` (pending count), `Departures` (pending count), `In house` (count), `Room status`. The search filters lists by guest name, code and room number.
- **Arrivals table:** Guest (a button opening the drawer: name and VIP, `code[ · company]`), Room (number or `Not assigned` badge, plus `Ready`/`Not ready` dot badge while not arrived, type below), Stay (`n nights`, `until EEE d MMM`), ETA (or `In at HH:mm`), Source, `Due on arrival` (stay total − paid, `Prepaid` in green when 0, `—` when arrived), and an action (`Check in` primary small, or a `Checked in` badge). Pending rows come first, then by ETA. Arrived rows are tinted. Empty: `No arrivals match`.
- **Departures table:** Guest, Room, Stayed (`d MMM – d MMM` plus nights), Source, Balance (red when > 0, `Paid` green, `Settled` once out), and an action (`Check out →` primary linking to the folio, or `{invoiceNo} · out at HH:mm`).
- **In house table** (sorted by room): Room plus type, Guest, Arrived, Departs (`Today` warn badge or a date), Rate plus plan, Balance (red when > 0), and a `Folio` link.
- **Room status board:** counts legend (short badges), then floors 1–3, each a grid (`2 / sm:4 / xl:8` columns) of room cards: number, type id, state label, and a context line (occupant surname plus ` · due out`, `Arriving: {surname}`, or the OOO reason before `—`). There is a 3px coloured left border by tone. Cards with an occupant or arrival open the drawer; others are disabled.
- Hosts the ReservationDrawer, CheckInModal and NewReservationModal (`onCreated` with `checkInNow` opens check-in).

### 14.4 `/reservations`: tape-chart calendar

- Header `Reservations` / `Drag a booking to move it to another room or other dates. Click an empty cell to create a booking.` Actions: a segmented nav (`ChevronLeft` −7 days, `Today` = reset start to today−2, `ChevronRight` +7) and primary `New reservation`.
- Legend row: range `d MMM – d MMM yyyy`, swatches `In house` (solid brand), `Confirmed` (brand-soft with brand-line border), `Checked out` (`#e9e6df`), `Out of order` (hatch), and `VIP` (crown).
- Grid constants: `COL = 76`px per day, `DAYS = 14`, `ROOM_COL = 168`px, initial start = today − 2. The container scrolls horizontally, the inner width is `ROOM_COL + COL × DAYS`, `select-none`.
- Sticky header row: a sticky `Room` cell, then day cells (`EEE` uppercase, day number, occupancy `%` for that night = `occupiedOn ÷ sellable`, with `title="x of y rooms sold"`). Today is highlighted brand-soft; weekends are sunken.
- **Unassigned lane** (only if any): a group header `Unassigned` in the warn tint with `n booking|bookings waiting for a room — drag onto a room`, and one row per unassigned confirmed booking (label `Unassigned` in warn, sub = first word of the type name). Unassigned rows are **not** drop targets.
- Per room type: a group header `{type name}` / `{n} rooms · base rate ₦x`, then a row per room (h-11). The sticky label shows the number and an hk sub-label (`Out of order` red, `Dirty` warn, `Inspected`, `Clean`). OOO rooms show a full-width hatched block `Out of order · {reason}`.
- Cells: clicking a cell for today or later on a non-OOO room opens the new reservation modal with `{roomId, checkIn}`. They are drag-over and drop targets with a hover highlight.
- **Bars:** `left = max((startIdx + 0.5) × COL, 0)`, `right = min((endIdx + 0.5) × COL, DAYS × COL)` (check-in and check-out happen mid-day, so a departure and an arrival share a cell). Bars are skipped if fully outside, inset 2px each side, `top-1.5 bottom-1.5 rounded-[5px] text-xs`. Styles: in house `bg-brand text-white`, confirmed `border border-brand-line bg-brand-soft text-brand`, checked out `bg-[#e9e6df] text-ink-3`. Content: crown (cream on in-house bars) for VIPs, label `{Surname}, {F}.`, and `{n}n`. `title` = `{code} · {label} · d MMM – d MMM · {source}`. Clicking opens the drawer.
- **Drag and drop** (HTML5): only confirmed and in-house bars are draggable. On drag start, record `grabOffset = floor((clientX − rect.left)/COL + clippedLeftNights + 0.5)` so the night you grabbed stays under the cursor. The dragged bar dims to 40%. On drop: in-house guests keep their dates; otherwise `newIn = days[dropIdx] − grabOffset`. Skip if nothing changed. Call `moveReservation`. On error, flash the target row (`animate-flash`, cleared after 1.9 s) and toast `Move blocked` with the error. On success, toast `Reservation updated` with the message.
- Visible bookings: non-cancelled with `checkIn <= end+1` and `checkOut >= start`.
- Footer note: `Percentages show rooms sold per night. Bars start at check-in ({checkInTime}) and end at check-out ({checkOutTime}), so a departure and an arrival can share a day.`

### 14.5 `/guests`: guest list

- Header `Guests` / `Every guest profile with stay history, spend and preferences. One record per person, shared by every desk.` Action `Export` (`Download`) writes `guest-list.csv` with columns `First name, Last name, Email, Phone, Nationality, Company, VIP, Stays, Spend on record, Marketing consent` (excludes anonymised profiles). Toast `Guest list exported` / `CSV with marketing consent per guest.`
- Summary strip (5): `Profiles`, `VIP guests`, `Corporate accounts`, `Marketing opt-ins`, `Possible duplicates` (amber when > 0).
- Toolbar: search (`Name, email, phone or company`, w-72) and filter pills with counts: `All guests`, `VIP`, `Corporate`, `In house`, `Possible duplicates`, `Blacklisted`.
- The table is sorted by spend desc, then stays desc. Columns: Guest (name, VIP, `BLACKLIST` pill, `Duplicate?` warn badge, company below), Contact (phone, email), Nationality, Stays, `Last stay`, `Spend on record` (compact, full value in the title, `—` when 0), and Status (`In house` badge, `Arrives d MMM`, or `—`). Rows link to `/guests/{id}`. Empty: `No guests match` / `Try another name, or clear the filter.` Footnote (`Users` icon): `Stays include history imported from the old records. Spend covers stays recorded in this system.`

### 14.6 `/housekeeping`: mobile-first task board

- Container `mx-auto max-w-5xl`. Header `Housekeeping`. Description in "mine" view: `{user name if housekeeping, else 'Grace Eze'} · today's assignments`; otherwise `All attendants · changes appear on the front desk straight away`. Segmented `My tasks` | `All tasks` | `Rooms`. The default is `My tasks` for the housekeeping role, else `All tasks`. "Mine" always means `assignee === 'u-hk'`. The page re-renders every 30 s to refresh "Started n min ago".
- Progress card: `{done} of {total} rooms done`, `{n} with guests arriving today`, and a brand progress bar (animated width).
- Open tasks are sorted in progress first, then rooms with an arrival today, then by room id, in a 2-column grid of **TaskCards**: the big room number (26px), `{type} · Floor n`, a task-type badge (Inspection brand / Stay-over info / Departure clean neutral), `Arrival {eta}` warn badge, `VIP in room` brass badge, `Occupied · {surname}` or `Vacant`, and the assignee name on the right. Notes appear in a sunken box. In-progress cards get a brand border and ring and `Started {formatDistanceToNowStrict} ago` (`Clock`). Large buttons: `Start cleaning` (`Play`; todo and not Inspection; toast info `Room n · cleaning started`), primary `Mark clean` / `Pass inspection` (`Check`; in progress, or any Inspection task; toast `Room n is clean` / `Room n inspected` with body `Front desk can now check in {guest}.` if someone arrives today, else `Front desk and calendar updated.`), and a ghost `Wrench` (`title="Report a fault"`).
- Empty: `All rooms done` / `New tasks appear here automatically when guests check out.`
- `Completed today` list: check icon, room, type, `{assignee} · HH:mm`, newest first.
- **Rooms view:** a list of all rooms: number, type, `RoomStateBadge`, OOO reason. Action: managers see `Return to service` on OOO rooms (toast `Room n returned to service` / `A full clean has been assigned before it goes back on sale.`); non-OOO rooms show a ghost `Report fault`.
- **Fault modal** (sm): `Report a fault · Room n` / `Creates a maintenance ticket. Blocking the room takes it off sale until it's fixed.` Issue select: `AC not cooling`, `Leaking tap or shower`, `TV not working`, `Light bulb out`, `Door lock fault`, `Blocked drain`, `Other` (Other shows `Describe the fault`). Checkbox `Block room from sale (out of order)`. Note `The maintenance team gets a WhatsApp alert (simulated in this prototype).` Primary `Send to maintenance`. Toast `Fault reported` / `Room n is out of order and blocked on the calendar.` or `Maintenance notified about Room n.`

### 14.7 `/pos`: restaurant and bar till

- Header `Restaurant & bar` / `Ring up orders, send them to the kitchen or bar, and settle them or charge them to a guest's room.` Segmented outlet: `Restaurant` | `Pool bar` (value `Bar`) | `Room service`.
- Left: item search (`Find item`, w-44) and category chips (`All` plus the menu categories in order: Mains, Light bites, Soups, Beer, Soft drinks, Spirits; active chip `bg-ink text-white`). Item grid (2 / sm 3 / xl 4 columns, min-h 92px): name, price, station (uppercase). Items in the ticket get a brand border and a qty bubble. Clicking adds one.
- Right: a ticket panel titled `Check #{counters.check}`, subtitle `Room service order` or `{Restaurant|Pool bar} · table {n}`, with a table-number input (default `4`, hidden for room service, `aria-label="Table number"`). Lines: name, `₦x each`, a stepper (`Trash2` when qty is 1, else `Minus`; `Plus`; `aria-label` `Less`/`More`), and the line total. Empty: `No items yet` / `Tap menu items to add them to this check.` Totals: `Subtotal · n items`, `Service charge and VAT`, `Total` (15px bold).
- Buttons (2×2): `Send order` (`ChefHat`; becomes `Sent` and disabled; toast info `Order sent` with `Kitchen ticket printed` and/or `Bar ticket printed` joined by ` · `), ghost `Clear`, `Settle now` (`CreditCard`), primary `Post to room` (`BedDouble`).
- **Settle modal:** `Settle ₦total` / `Walk-in diner or a guest paying directly.` Four large buttons: Cash, Card, Bank transfer, Mobile money. Toast `Check #n settled` / `₦total by {method}. Receipt printed (simulated).`
- **Room picker modal:** `Post ₦total to a room` / `Only in-house guests can be charged. Confirm the surname to prevent posting to the wrong room.` Search (`Room number or guest name`) and a list of in-house stays sorted by room: room, `First L.`, VIP, `out EEE d`, `bal. ₦x`. After selecting, a `Guest surname` field (hint `Ask the guest to state their surname and sign the docket.`, error `Doesn't match the guest in this room`) must match case-insensitively to enable `Post to Room {n}`. Toast `Check #n posted to Room {n}` / `₦net net now shows on {guest}'s folio.` Errors toast `Not posted`.
- `Recent checks` panel (subtitle today): the latest 6 tickets with `#n`, `{outlet} · HH:mm`, a `Room n` brand badge or a settlement badge, and the total incl. taxes. Empty: `No checks closed yet today`.

### 14.8 `/reports`

- The whole page is wrapped in `.print-area`. Header `Reports`. Description `d MMM – d MMM yyyy · closed days up to last night's audit · 24 rooms`. Actions: Segmented `7 days` / `14 days` / `30 days` (default 30), `PDF` (`Printer`, `window.print()`, `no-print`), and primary `Export CSV` (`no-print`).
- Inventory = `rooms.length` (24). KPIs over the last N history days: `Occupancy` (sold ÷ (24 × days), 1 decimal; hint `n room nights sold`), `ADR` (`Average daily rate`), `RevPAR` (`Revenue per available room`), `Room revenue` (compact; hint `n% of total`), `Total revenue` (compact; hint `Net of VAT and service charge`).
- 2×2 panels: `Occupancy` (TrendChart, domain [0,1], % format; subtitle `Rooms sold ÷ rooms available, per night`), `Average daily rate` (TrendChart orange `SERIES[1]`, domain [40000, 65000], compact; subtitle `Room revenue ÷ rooms sold, per night`), `Revenue by department` (RankedBars Rooms / Food & beverage / Other; subtitle `Net revenue for the period`), `Room revenue by booking source` (RankedBars sorted desc; subtitle `Direct channels avoid 15–18% OTA commission`).
- `Daily revenue report` table (subtitle `The same figures as the CSV export`), newest first: Date (`EEE d MMM`), Sold, Occ., ADR, RevPAR, Rooms, F&B, Other, Total, plus a bold totals footer row.
- CSV: `{codePrefix lower}-daily-revenue-{first}-to-{last}.csv`, columns `Date, Rooms sold, Occupancy %, ADR, RevPAR, Room revenue, F&B revenue, Other revenue, Total revenue` (occupancy to 1 decimal, ADR and RevPAR rounded). Toast `Report exported` / `Daily revenue CSV downloaded. It opens in Excel or Google Sheets.`

### 14.9 `/rates`: Rooms & rates (Tabs inside one Panel)

Header `Rooms & rates` / `Prices, restrictions and offers. Changes apply straight away to the booking website and to new bookings at the front desk.` Tabs: `Rate calendar`, `Room types`, `Seasons & weekends`, `Promo codes`.

- **Rate calendar:** nav (prev is disabled when start ≤ today; `Today`; next +7), the range, a legend (`Season` brass swatch, `Special rate` brass dot, `Closed to new bookings` danger swatch), and `Bulk update` (`SlidersHorizontal`). A table (min-w 1100) with a sticky `Room type` column (name, `Base ₦x`) and 14 day columns (header `EEE`, `d MMM`, season name in brass). Each cell is a button: price as `35k` / `38.5k` (1 decimal when not a whole thousand, struck through when closed), `n left` (red when ≤ 1, single-night `typeAvailability`), and `Closed` (red) or `Min Nn` (warn). Cell backgrounds: closed `bg-danger-soft/70`, season `bg-brass-soft/60`, weekend `bg-sunken`. Special-rate dot in the top-right. The title tooltip summarises the cell. Footnote: `Prices are room-only, per night, before service charge and VAT. Bed & breakfast adds ₦8,000 and the corporate rate takes 15% off. Click a day to change it.`
  - **Day editor** (sm): title `{type} · EEEE d MMM`. A breakdown box (`Base rate`, `Weekend uplift +n%`, `{season} ±n%`, `Standard price for this day`). `Price for this day (₦, room only)` with a `Use standard` button and hint `Special rate. It overrides the standard price.` / `Matches the standard price.` `Minimum stay for arrivals on this day` (`No minimum`, 2, 3, 4, 5, 7 nights). Checkbox `Close to new bookings (stop-sell)` with sub `Hides the room type online for this night. Front desk can still book it.` Save calls `setDayRules([type],[date],{price: value && value !== derived ? value : null, stopSell, minStay})`. Toast `Rate saved` / `{type} · EEE d MMM · ₦x[ · closed]`.
  - **Bulk update** modal: `Bulk update` / `Change many days and room types at once, for example raising weekend prices for a conference.` Room-type checkboxes (all ticked), From (today) and To (today+6), day-of-week toggles Sun–Sat (all on), Change select (`Adjust price by %` default 10, `Set a fixed price`, `Set minimum stay`, `Close to new bookings`, `Reopen for sale`, `Reset to standard`), and the value field (`Price (₦)` / `Percent (use − to lower)` / `Nights`). Footer `n day-rates will change`. Apply → toast `Rates updated` / `n days × n room types`.
- **Room types:** 3 cards: name and id, `{bed} · {size} m² · up to n guests · {view}`, `Base rate per night (₦)` input plus a `Save` button (enabled when changed; toast `{type} base rate updated` / `Now ₦x. Days with a special rate keep their price.`), the price per rate plan, and room-number chips (OOO in red with the reason as the title).
- **Seasons & weekends:** a `Weekend pricing` card (`Added to every Friday and Saturday night, on top of the base rate.`, `Uplift (%)`, Save; toast `Weekend pricing saved`). A `Seasons` table (`Date ranges that raise or lower every price, for festive periods, conferences or quiet months.`): name plus an `Ended` badge, dates `d MMM yyyy – d MMM yyyy`, adjustment (green +, red −), and a delete button (`aria-label="Remove {name}"`, toast `{name} removed`). Empty: `No seasons yet`. Add row: Name (`e.g. Christmas & New Year`), Start (today+14), End (today+20), `± %` (20), `Add`. Toast `{name} added` / `Prices on the rate calendar and booking website updated.`
- **Promo codes:** table: Code (mono), `n% off room rate`, Valid until, Times used, Note, Status (`Expired` / `Active` ok dot / `Paused` warn dot), and a `Pause`/`Activate` ghost button (not on expired codes). Create row: `New code` (upper-cased, mono, placeholder `e.g. WEEKEND15`, shows the store error inline), `% off` (10; must be 1–50), `Valid until` (today+30, min today), `Note` (`Who it's for`), `Create`. Toast `{code} created` / `Guests can use it on the booking website now.` Footnote (`Lock`): `Discounts are capped at 50%. Larger discounts need a manual rate and manager approval.`

### 14.10 `/audit`: audit log

Header `Audit log` / `Every booking, payment, void and status change, with the person who made it and when.` Action `Export` → `audit-log.csv` (`Time, User, Module, Action, Detail, Reference`, filtered rows, no toast). Toolbar: search (`Search actions, guests, references`, which matches action, detail, ref and actor name), module select (`All modules` plus the 10 modules), staff select (`All staff` plus every actor id present, shown by `actorName`), and on the right a `Lock` icon with `{n} entries · entries can't be edited or deleted`. Table: Time (`d MMM, HH:mm`), Staff (avatar plus name; `SY` neutral for system and web), Module badge (tones: Reservations info, Front desk brand, Billing brass, POS warn, Housekeeping ok, Maintenance danger, Guests info, Rates brass, Settings neutral, System neutral), Action (medium), Detail (min-w 320), Ref. Empty: `No entries match these filters`.

### 14.11 `/settings` (Tabs: `Property`, `Roles & permissions`, `Approvals`)

Header `Settings` / `Property details, who can see what, and which actions need a manager's approval. Every change is logged.`

- **Property:** a form of 11 fields (2 columns), each prefilled from `HOTEL`: `Hotel name` (hint `Shown on invoices, the booking website and emails`), `Short name` (`Used in the staff sidebar`), `Location line`, `Address` (full width), `Reservations phone`, `Reservations email`, `Website`, `Tax ID (TIN)` (`Printed on tax invoices`), `CAC registration number`, `Check-in from` and `Check-out by` (`type="time"`). `Save changes` saves only the changed (trimmed) fields and is disabled when nothing changed or the name is empty. Toast `Property settings saved` / `Invoices, the booking website and staff screens now use the new details.` `Discard` appears when there are changes. Aside: `Taxes and charges` (`Lock`): Service charge 10%, `VAT (on room + service)` 7.5%, Currency `Naira (₦)`, and the note `Tax rates are locked after go-live. Changing them mid-year needs the accountant's sign-off, so it's done by the support team.` Second card: `Invoice bank details` (bank, account, account name).
- **Roles & permissions:** a matrix with one row per `SCREEN_LABELS` entry (14) and columns for the 4 role labels. The manager column shows a grey check (`aria-label="Always allowed"`); other cells are checkboxes (`aria-label="{Role} can open {Screen}"`) that call `setPermission`. Toast `Access granted|Access removed` / `{Role} · {Screen}. Applies on their next click.` Note `Managers always have full access. Unticking a screen hides it from that role's menu and blocks the page.` `Staff accounts` section (`In the live system each person signs in with their own password and a code from their phone.`): table with Name (avatar, name, title), Role, `Two-factor sign-in` (`Required` ok dot for manager and frontdesk, else `Optional`), and `Last activity` (that user's latest audit timestamp, or `—`).
- **Approvals:** an `Approval rules` card with toggle switches (`role="switch"`, `aria-checked`): `Voiding a charge needs a manager` (live, toggles `voidNeedsApproval`; toast `Voids now need approval` / `Voids no longer need approval` with body `Logged in the audit trail.`), `Booking a blacklisted guest needs a manager` (locked on, `Lock` icon), and `Checking out with a balance is blocked` (locked on). Each has its body text: `Front desk staff must ask the duty manager to enter their PIN before a charge is removed from a guest bill.` / `Front desk sees the reason and can't save the booking.` / `The bill must be settled, or moved to a company account, before check-out.` The `Manager PIN` card (`Used to approve voids at the front desk and restaurant. Four digits, never shared by email or WhatsApp.`) has `New PIN` and `Repeat PIN` (error `Doesn't match`), which must be exactly 4 matching digits. `Change PIN` → `updateSettings({managerPin})`, toast `Manager PIN changed` / `The old PIN stops working straight away.`

---

## 15. Later-phase preview screens (static sample data; manager only by default)

All three show a `PreviewBanner` and use local constant data, with dates relative to `businessDate`.

### 15.1 `/inventory` (Phase 2, weeks `4–5`)

- Header `Inventory` / `Stock in each store, reorder alerts, and every movement in and out.` Primary `Reorder {n} low items` (`ClipboardList`) → info toast `Purchase orders arrive in Phase 2` / `{n} items below par would be grouped into one draft order per supplier.`
- Banner: `Sample stock figures, not linked to the restaurant till yet. In the live system, each sale on the till deducts ingredients by recipe, and stock counts show the variance against expected levels.`
- KPIs: `Stock value` (Σ onHand × cost, compact), `Items below par` (warn), `Wastage this week` (`naira(2 × 6500)` = ₦13,000), `Last full count` (today−6, `EEE d MMM`).
- 15 items (name, store, unit, onHand, par, cost, supplier):

| Item | Store | Unit | On hand | Par | Cost ₦ | Supplier |
|---|---|---|---|---|---|---|
| Star lager 60cl | Bar store | bottle | 14 | 48 | 950 | Beverage distributor, Ikeja |
| Heineken 60cl | Bar store | bottle | 52 | 48 | 1150 | Beverage distributor, Ikeja |
| Guinness stout | Bar store | bottle | 38 | 36 | 1050 | Beverage distributor, Ikeja |
| Hennessy VS 70cl | Bar store | bottle | 4 | 6 | 42000 | Wine & spirits wholesaler |
| Bottled water 75cl | Bar store | pack of 12 | 18 | 20 | 2400 | Water depot, Lekki |
| Basmati rice | Kitchen store | bag (25kg) | 2 | 6 | 68000 | Mile 12 market |
| Vegetable oil | Kitchen store | keg (25L) | 3 | 4 | 62000 | Mile 12 market |
| Chicken (whole, frozen) | Kitchen store | kg | 46 | 40 | 4200 | Poultry cold room, Ikorodu |
| Croaker fish | Kitchen store | kg | 12 | 15 | 6500 | Fish market, Epe |
| Tomato paste | Kitchen store | carton | 5 | 4 | 18500 | Mile 12 market |
| Guest toiletry kits | Housekeeping store | kit | 22 | 60 | 1800 | HotelPro Supplies |
| Bath towels | Housekeeping store | piece | 140 | 120 | 7500 | HotelPro Supplies |
| Bed sheets (king) | Housekeeping store | set | 64 | 60 | 14000 | HotelPro Supplies |
| Toilet rolls | Housekeeping store | pack of 10 | 30 | 25 | 3800 | Lagos wholesale |
| Room freshener | Housekeeping store | can | 9 | 12 | 2100 | Lagos wholesale |

- Tabs by store (`All`, `Bar store`, `Kitchen store`, `Housekeeping store`, with counts). Table: Item plus supplier, Store, On hand plus unit, Par, Level (a 20-unit bar: red < 50% of par, amber < 100%, green otherwise; badges `Reorder now` / `Low`), Unit cost, Value.
- `Recent movements` panel (`Received, issued, transferred and wasted`). Icons: Issue `ArrowUpRight`, Received `ArrowDownLeft`, Transfer `ArrowRightLeft`, Wastage `Trash`. Rows (day offset, kind, item, qty, note, by): (0, Issue, Star lager 60cl, −24, `Bar store → Pool bar`, Musa Ibrahim); (0, Issue, Guest toiletry kits, −18, `Daily room set-up`, Joy Akpan); (−1, Received, Chicken (whole, frozen), +40, `GRN-0218 · Poultry cold room`, Store keeper); (−1, Wastage, Croaker fish, −2, `Spoiled, cold room door left open`, Head chef); (−2, Transfer, Bottled water 75cl, −4, `Bar store → Housekeeping (minibars)`, Store keeper); (−2, Received, Heineken 60cl, +48, `GRN-0217 · Beverage distributor`, Store keeper). Line: `{kind} · {note} · {by} · EEE d MMM`.

### 15.2 `/channels` (Phase 3, weeks `6–7`)

- Header `Channel manager` / `One place to manage prices and availability on every booking site, so the hotel never sells the same room twice.` Button `Sync now` (`RefreshCw`) → info toast `Sync arrives in Phase 3` / `Rates and availability will push to each channel within a few minutes of any change.`
- Banner: `The OTA connections aren't live yet. Revenue figures come from the last 30 days of bookings, and website prices come from your live rate calendar. In Phase 3 we connect through a certified channel-manager partner for two-way sync.`
- 4 channel cards: Hotel website (source Website, 1.5% payment fee, `Live` badge, `Globe` icon), Booking.com (17%), Expedia (18%), Airbnb (15%, no source) (the last three show a `Phase 3` badge and a `Link2` icon). Each shows `Room revenue, 30 days`, `Share of rooms revenue`, `Payment fee`/`Commission` (pct; 1 decimal when < 10%), and `Cost, 30 days`.
- Brass callout: `{₦ total OTA commission} paid in OTA commission over the last 30 days. Every booking moved from an OTA to the hotel website saves 15–18% of the room rate.`
- `Rate parity, next 7 days` (`Your website price compared with what each OTA shows guests`, `{n} alerts` danger badge): parity rows for each day × type × [Booking.com, Expedia] with OTA price = `round100(direct × (1 + drift))`, where the drift map is `{'Expedia|DLX|2': -0.04, 'Booking.com|EXS|4': -0.06}` (day index from today). Shows the alerts first, then the first 8 in-parity Booking.com rows. Columns Date, Room type, Channel, Website, OTA shows, Parity (`OTA cheaper by ₦x` red, or an `In parity` badge). Note: `An OTA showing a lower price usually means a promotion was switched on in its extranet. The live system alerts the manager by email the moment it happens.`
- `Availability that would be sent` (`Rooms left per night, from the live calendar`): type id × 7 days of single-night `typeAvailability`; `×` in red when stop-sell, amber when ≤ 1. Note `× = closed to new bookings on the rate calendar.`
- `Room mapping` (`How each channel names your room types`): the "Deluxe King maps to" column: Hotel website `Deluxe King`, Booking.com `Deluxe King Room`, Expedia `Deluxe Room, 1 King Bed`, Airbnb `Lagoon-side king room`. (Full mapping data: STD → `Standard Room` / `Standard Queen Room` / `Standard Room, 1 Queen Bed` / `—`; EXS → `Executive Suite` / `Executive Suite with Lagoon View` / `Executive Suite` / `Executive suite on the lagoon`.)

### 15.3 `/events` (Phase 3, weeks `6–7`)

- Header `Events & banquets` / `Hall bookings, quotes, banquet event orders and deposit schedules.` Primary `New enquiry` (`Plus`) → info toast `Event bookings arrive in Phase 3` / `Quotes, contracts and deposit schedules will be created from here.`
- Banner: `Sample events to show the layout. In the live system, event deposits post to accounting, banquet orders go to the kitchen and housekeeping, and guest-room blocks for wedding parties link to the reservations calendar.`
- Halls: Lagoon Hall (`250 banquet · 400 theatre`), Palm Room (`60 classroom · 90 theatre`), Boardroom (`14 boardroom`).
- Events (start offset days, length days, pax, status, value ₦, paid ₦, times, menu, set-up, AV):
  1. **Kestrel Energy quarterly training**, Kestrel Energy Ltd, Palm Room, +2, 2 days, 45, Confirmed, 2,850,000, paid 2,850,000, `08:30 – 17:00`, `Breakfast buffet, two tea breaks, working lunch`, `Classroom, 6 tables of 8, trainer table`, `Projector, 2 handheld mics, flip charts`
  2. **Okafor–Bello wedding reception**, Mrs Ngozi Okafor, Lagoon Hall, +6, 1, 220, Contract signed, 8,400,000, paid 4,200,000, `16:00 – 23:30`, `Cocktail canapés, three-course plated dinner, cake service`, `22 round tables of 10, high table, dance floor`, `Stage lighting, PA system, DJ booth power` (selected by default)
  3. **Fintech founders breakfast**, Lekki Founders Circle, Boardroom, +1, 1, 12, Tentative, 360,000, 0, `07:30 – 10:00`, `Continental breakfast, fresh juice`, `Boardroom table`, `Screen with HDMI, video-call camera`
  4. **Legal practitioners’ annual dinner** (curly apostrophe), Victoria Island Law Society, Lagoon Hall, +13, 1, 150, Quote sent, 5,250,000, 0, `18:30 – 23:00`, `Welcome drinks, buffet dinner, dessert station`, `15 round tables of 10, lectern`, `Lectern mic, 2 screens, live band power`
  5. **Product launch rehearsal**, Brightline Telecoms, Palm Room, +9, 1, 30, Enquiry, 900,000, 0, `10:00 – 15:00`, `Lunch buffet`, `Theatre, 30 chairs, stage riser`, `LED screen, wireless mics`
- Status tones: Enquiry neutral, Quote sent info, Tentative warn, Contract signed brand, Confirmed ok.
- KPIs: `Events, next 14 days` (5), `Guests expected` (Σ pax, `en-NG`), `Confirmed revenue` (Confirmed plus Contract signed, compact), `Pipeline incl. quotes` (Σ value, compact).
- `Hall calendar` (14 days from today, min-w 980): rows per hall, bars positioned by percentage (`left = start/14`, `width = days/14`). Confirmed or contracted bars are solid brand; others are dashed brand-soft. The selected bar has a brass ring. Bars show the name and `n guests`. Legend `Solid = confirmed or contracted. Dashed = enquiry, quote or tentative hold.`
- `Events` table (sorted by start, rows select an event): Event plus client, Date, Space, Guests, Status, Value (compact), Deposit (% paid or `—`; amber when contract signed and < 50% paid).
- `Banquet event order` panel for the selected event: Client, Date (`+ n day` for multi-day), Times, Space, Guests, Menu, Set-up, AV. `Deposit schedule`: `On signing (50%)` due start−21 and `Balance (50%)` due start−7, each with `Paid` / `Overdue` (due date in the past) / `Due` badges.

---

## 16. Guest-facing booking website: `/book`

No sign-in and no staff shell. Background `#faf8f4`, borders `#e8e2d6`, inner dividers `#efeae0`, cards `rounded-xl bg-white`. Steps: `rooms → details → pay → done`.

- **Header** (h-16, max-w-6xl): monogram plus the serif hotel name. Nav (md+, plain non-link text): `Rooms & suites`, `Dining`, `Meetings`, `Contact`. Phone as a `tel:` link (sm+).
- **Hero** (hidden on the done step): brand-green band with 12 faint wave paths at 8% opacity. Eyebrow = `HOTEL.tagline` (uppercase, tracking 0.14em). Serif h1 `Book direct and get our best rate, guaranteed.` (32/40px). A search bar of four cells: Check-in date (min today; adjusts check-out; resets to the rooms step), Check-out (min check-in+1; resets step), Guests select (`1 adult` / `2 adults` / `3 adults`, default 2), and a nights cell (`n nights` or `Choose dates`). Defaults: today → today+2.
- **Rooms step:** serif h2 `Choose your room` and `EEE d MMM – EEE d MMM · prices per night, before tax`. One card per room type (image 300px on the left at md+, `RoomVisual`): serif name, chips (`Maximize2` size m², `BedDouble` bed, `Users` `Up to n`, `Mountain` view), description, and amenities joined with ` · `. Status pills: `Only {n} left` (when ≤ 2 and bookable), `Sold out for these dates`, `Not suitable for {n} guests` (capacity), `Not available on {dates}` (stop-sell), `Minimum {n} nights from {d MMM}`. Unbookable cards are at 60% opacity. Two rate rows: `Room only` and `Bed & breakfast` (`Buffet breakfast for two · ` prefix), both with `Free cancellation until 48 hours before arrival`. Price: `avg` prefix when nightly prices vary, `naira(q.average || baseRate)`, and below it `₦x total incl. taxes`. `Select` (primary; disabled when unbookable or 0 nights) moves to details and scrolls to the top smoothly.
- **Details step** (left column plus a sticky summary on the right at lg):
  - Back link `← Change room`.
  - `Your details`: First name, Last name, Email (hint `Your confirmation is sent here`, error `Enter a valid email`, regex `^\S+@\S+\.\S+$`), `Phone (WhatsApp)` (≥ 10 digits; hint `For arrival updates on WhatsApp`; error `Enter a valid phone number`), `Estimated arrival` (12:00, 14:00, 15:00 default, 17:00, 19:00, 21:00, 23:00), and `Special requests` (placeholder `e.g. high floor, cot for a baby, celebrating an anniversary`). Autocomplete attributes: given-name, family-name, email, tel.
  - `Add to your stay` extras (checkboxes): `Airport pickup (MMIA)`, `Driver meets you at arrivals with a name board`, ₦25,000, dept Transport; `Early check-in from 10:00`, `Room guaranteed ready on arrival`, ₦15,000, dept Other.
  - `Promo code`: input (placeholder `e.g. DIRECT10`) plus `Apply`. Errors `This code has expired.` (exists but inactive or past `validUntil`) or `We don't recognise that code.` Success `{CODE} applied: n% off the room rate.`
  - Marketing checkbox: `Send me occasional offers from {HOTEL.name}. You can unsubscribe at any time. We handle your data in line with the NDPA.`
  - `Continue to payment` (lg primary) validates and shows errors only after an attempt.
- **Pay step:** back link `← Back to your details`. `How would you like to pay?` offers two option cards: `Pay in full now` (total; `Nothing to pay at the hotel`) and `Pay first night now` (deposit = `withTaxes(averageRate + extrasNet).total`; `Balance of ₦x at check-in`). A Paystack mock card: header `Secure card payment · Paystack` with a green `Lock` and a `Test mode` warn pill; Card number `4084 0840 8408 4081`, Expiry `12 / 29`, CVV `408` (prefilled, mono); and a full-width `Pay ₦x` button that shows a spinner `Processing payment…` for **1.6 s**. Note: `Prototype: no money moves. The live build connects to Paystack or Flutterwave, with Stripe for international cards.`
- **Payment** calls `createReservation` with a new guest (marketing flag), `roomId: null` (unassigned, so it shows in the calendar's Unassigned lane), source `Website`, the chosen plan, `rate = stay.average` (after promo), `promoCode`, `eta`, notes = requests and `Promo {CODE} (−n%)` joined with ` · `, extras as charges, payment `{method: 'Paystack', amount: dueNow, ref: 'PSK-T' + 8 random digits}`, and `createdBy: 'web'`. Then go to done and scroll to the top.
- **Summary aside** (lg sticky top-6): room image (16:9), serif type name, `{plan} · n adults`, Check-in `EEE d MMM` / `from {checkInTime}`, Check-out / `by {checkOutTime}`. Lines: `₦x × n nights` (or `Room, n nights` plus a per-night breakdown when prices vary) = gross; promo line in green `{CODE} · n% off` = −discount; extras; `Service charge 10%`; `VAT 7.5%`; `Total`.
- **Done step:** a check icon in an ok circle, serif h1 `You're booked, {First}.`, `Booking reference {code}. We've sent the confirmation to {email} and to WhatsApp.` A details grid: Room, Dates, Guests, Paid now, Due at hotel, Arrival (`from hh:mm`). A WhatsApp preview (`MessageCircle` icon, `WhatsApp message sent to {phone}`) in a green bubble: `Hello {First}, your stay at {HOTEL.name} is confirmed ✓` / `Ref: {code}` / `{type}, d MMM – d MMM` / `Check-in from {time}. Reply to this chat for anything you need before you arrive.` Buttons `Make another booking` (resets the form) and subtle `See it in the staff calendar →` (links to `/reservations`).
- **Footer:** `{address} · {email}` and `Best rate guaranteed when you book direct · Payments secured by Paystack`.
- The booking site does not check the blacklist (it always creates a new profile), and it never assigns a room.

---

## 17. Audit log catalogue

Every entry is `{module, action}` with a generated detail (§9.4). The full set the app can produce:

| Module | Actions |
|---|---|
| Reservations | Online booking · Reservation created · Reservation amended · Booking cancelled |
| Front desk | Check-in · Check-out · Room move |
| Billing | Payment received · Charge posted · Charge voided |
| POS | Posted to room · Bill settled · *(seed only)* Void approved |
| Housekeeping | Cleaning started · Room cleaned · Inspection passed · *(seed only)* Tasks assigned |
| Maintenance | Room out of order · Fault reported · Returned to service |
| Guests | Profile updated · Marked VIP · VIP removed · Guest blacklisted · Blacklist removed · Profiles merged · Personal data erased |
| Rates | Base rate changed · Rates updated · Weekend pricing · Season added · Season removed · Promo code created · Promo paused · Promo activated |
| Settings | Property settings saved · Access granted · Access removed · Approval rule changed |
| System | Night audit closed |

The audit log is append-only in the UI (no edit or delete), stored newest first.

---

## 18. SEO, metadata and accessibility

Replicate exactly what exists. **Do not add** robots.txt, a sitemap, Open Graph or Twitter tags, a web manifest, structured data, per-page titles or `generateMetadata`. This is an internal demo tool.

- `app/layout.tsx` exports:
  ```ts
  export const metadata: Metadata = {
    title: {
      default: `${HOTEL.name} · Property Management`,
      template: `%s · ${HOTEL.shortName}`,
    },
    description: "Hotel management system prototype with sample data.",
  };
  ```
  Every page is a client component and none sets a title, so every route's `<title>` is `Serena Hotel and Suites · Property Management`. The value is computed from `HOTEL` at build time, so renaming the hotel in Settings does **not** change the tab title.
- `<html lang="en">`. Default Next viewport (no custom `viewport` export). Favicon: the default `app/favicon.ico`.
- Server-rendered HTML contains only the StoreGate splash (`{hotel name}` / `Loading property data`), because all data is client-side. Crawlers see no content. This is intentional for a browser-only prototype.
- Accessibility patterns to keep: `role="dialog"` and `aria-modal` with Escape-to-close and focus on open; `role="tablist"`/`tab` with `aria-selected`; `role="switch"` with `aria-checked`; `aria-live="polite"` toasts; `aria-label`s on icon-only buttons (Open menu, Close menu, Close, Dismiss, Previous week, Next week, Less, More, Remove …, Table number); `aria-hidden` on decorative SVGs; visible `focus-visible` outlines on buttons; inputs and labels associated via wrapping `<label>`.

---

## 19. Responsive behaviour and print

- Staff sidebar from `lg`; below that, a hamburger drawer. Topbar elements progressively hide (`sm`, `md`).
- Housekeeping is designed for phone width (single-column cards, `size="lg"` touch buttons); demo it in a second, phone-sized window.
- Wide tables and calendars scroll horizontally inside `.scroll-thin` containers. The reservations and rate calendars have sticky first columns.
- Booking site: stacked on mobile; room image on the left at `md`; summary sidebar at `lg`.
- **Print** (`@media print`): everything is hidden except `.print-area` (positioned at inset 0 with 24px padding, no border or shadow). `.no-print` is removed. Used by the invoice (`Print or save PDF`) and the reports page (`PDF`).

---

## 20. Known quirks to preserve

Keep these exactly. They are part of the original's behaviour:
1. Dashboard "pts vs last week" divides last week's rooms sold by a hard-coded **23**, while today's occupancy divides by sellable (non-OOO) rooms. Reports use `rooms.length` (24).
2. The front-desk description hard-codes `check-in from 14:00, check-out by 12:00` (it does not read `HOTEL`).
3. "My tasks" in housekeeping always means Grace (`u-hk`), whoever is signed in.
4. Tasks created on check-out and return-to-service use ids `t-{counters.id+1}`, while seed tasks use `t{n}`.
5. A PIN-approved void records `approvedBy: 'u-gm'` (it assumes the GM entered the PIN).
6. Night audit never advances the business date; the day only changes with the real calendar (auto-reseed).
7. `createReservation` doesn't check the blacklist; only the staff UI blocks it.
8. Recent POS checks are not filtered by date.
9. Seed extra-charge times use `` `${date}T20:${String(10 + idSeq).slice(-2)}:00` ``.
10. Reports' ADR chart has a fixed domain `[40000, 65000]`.
11. The login page's booking-site link and the sidebar's `Booking website` are plain `<a>` tags, not `next/link`.
12. The tab title never changes per page or after a rename (§18).

---

## 21. README (verbatim) and the demo script

Create `README.md` with exactly this content. Its demo script is also the end-to-end acceptance scenario.

````md
# Hotel management system — clickable prototype

A front-end prototype of the proposed hotel management system (proposal HMS-2026-014), built for the client demo. All data is fake and lives in the browser. There is no backend, and no payments or messages are actually sent.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

For the demo itself, use the production build. It is faster and closer to the real thing:

```bash
npm run build && npm start
```

Use **Reset demo data** (bottom of the sidebar) between rehearsals. The data also reseeds automatically on a new calendar day, so "today" always has arrivals and departures.

## Make it the client's hotel

| What | Where |
|---|---|
| Hotel name, address, phone, TIN, bank details, taxes, check-in/out times, manager PIN | `lib/config.ts` → `HOTEL` |
| Room types | `lib/config.ts` → `ROOM_TYPES` |
| Starting rates, seasons, promo codes | `lib/seed.ts` (end of `buildSeed`). They can also be changed in the app under **Rooms & rates**. |
| Menu and prices | `lib/config.ts` → `MENU` |
| Staff names | `lib/config.ts` → `USERS`, `ATTENDANTS` |
| Rooms, guests and bookings | `lib/seed.ts` |
| Room photos | Add `public/rooms/std.jpg`, `dlx.jpg` and `exs.jpg`. Until then, an illustration is shown. |
| Brand colours | `app/globals.css` → `--color-brand`, `--color-brass` |

## Demo script (30–40 minutes)

Sign-in is a role picker with no passwords. The manager PIN for approvals is **2580**.

1. **Login (1 min).** Show the four roles and explain that each sees only its own screens.
2. **Dashboard, as Adaeze, the GM (2 min).** Occupancy, arrivals and departures, the 30-day revenue chart, the "Needs attention" list, and the live activity feed.
3. **Booking website (5 min).** Open *Booking website* in a new tab. Book tonight, add airport pickup, and pay in test mode. Show the confirmation and the WhatsApp preview.
4. **Reservations calendar (5 min).** The new booking appears in the *Unassigned* lane. Drag it onto a free room. Then drag a booking onto an occupied room: it is blocked with a red flash and a message. Click an empty cell to start a phone booking, pick a booked room, and show the **Double booking prevented** panel.
5. **Check-in, as Tunde at the front desk (5 min).** Check in Folake Adebayo (VIP, Room 307). Show the ID details, the room choice listing inspected rooms first, the deposit, and the signature pad.
6. **Housekeeping on a phone (5 min).** Open `/housekeeping` in a second window at phone size, signed in as Grace. Room 104 is dirty and Tobi Akinola is arriving. Tap *Start cleaning*, then *Mark clean*. The front desk's *Not ready* label changes to *Ready* without a refresh.
7. **Restaurant (4 min), as Adaeze or Musa.** Ring up jollof rice and a Chapman, then *Send order* and *Post to room* (307, surname "Adebayo"). Open Folake's folio: the charge is there.
8. **Check-out (5 min).** Departures → Daniel Mensah. Check-out is blocked by the outstanding balance. Take a split payment (card + cash). Try to void the laundry charge as Tunde: a wrong PIN is refused and 2580 works. Then check out: the invoice is issued and Room 203 goes to housekeeping.
9. **Reports and audit log (3 min), as Adaeze.** Occupancy, ADR, RevPAR, revenue by department and source, and a real **CSV export**. The audit log shows everything you just did, with names and times. Run **night audit** from the dashboard.
10. **Roles (1 min).** Sign in as Tunde and open `/reports`: *Not available for your role*.
11. **Guests (3 min), as Adaeze.** Open *Guests* and filter by *Possible duplicates*. Open Chiamaka Nwosu (VIP) and merge the duplicate profile: the phone booking moves across. Show stay history, preferences, consent, and **Export guest data** (NDPA). Peter Adamu is blacklisted. Try booking him as Tunde, and the booking is blocked.
12. **Rooms & rates (3 min).** The rate calendar shows weekend uplift, the *Trade fair week* season, closed dates for Standard rooms, and minimum stays. Change a price or base rate, then refresh the booking website: the new price is there. Try promo code **DIRECT10** on the booking website.
13. **Settings (2 min).** Tick *Reports* for Front office, then sign in as Tunde: Reports now appears. Switch off void approval and show that the PIN prompt disappears. Change the hotel name, and the invoice and booking website follow.
14. **Later phases (2 min).** Inventory, Channel manager (its rate-parity alerts use your live prices) and Events are labelled **Preview**. Use them to show where Phases 2 and 3 are heading.

End on the timeline in the proposal. Steps 2–5 and 8–9 are Phase 1, and housekeeping and POS are Phase 2.

### Be honest about what's simulated

Payments (Paystack test screen), email, WhatsApp, key-card encoding, kitchen printers and PDF generation are shown as messages only. Inventory, Channel manager and Events are design previews with sample data. The availability checks, pricing (10% service charge, then 7.5% VAT), folio balances, check-out rules, room-status changes, void approvals and the audit trail are real logic.

### Live-update tip

The sync between windows uses the browser's storage, so both windows must be **in the same browser on the same computer**. A real phone won't sync with the laptop until there is a backend. For the phone moment, use a second window, or Chrome DevTools device mode in a second window.

## Structure

```
app/
  login/                 role picker
  book/                  guest-facing booking engine
  (staff)/               sidebar layout with role guard
    dashboard/ front-desk/ reservations/ folio/[id]/ guests/ guests/[id]/
    housekeeping/ pos/ reports/ rates/ audit/ settings/
    inventory/ channels/ events/     Phase 2/3 previews (sample data)
components/              UI primitives, modals, check-in flow, folio, charts
lib/
  config.ts              hotel settings, rates, menu, users, permissions
  seed.ts                demo data, generated relative to today
  store.ts               zustand store; every action writes an audit entry
  availability.ts        overlap check and inventory per room type
  pricing.ts             service charge, VAT and folio totals
  rates.ts               nightly prices: base rate, weekend uplift, seasons, day rules, promos
  guests.ts              duplicate detection and lifetime guest stats
```
````

---

## 22. Acceptance checklist

Run these before you report completion.

**Build**
- [ ] `npm install && npm run build` succeeds with no TypeScript errors. The route table shows `/folio/[id]` and `/guests/[id]` as Partial Prerender (◐) and everything else as Static (○).
- [ ] `npm run dev` serves `http://localhost:3000`; `/` redirects to `/login`.

**Data and persistence**
- [ ] First load shows the `Loading property data` splash, then seeds. `localStorage['hms-demo-data-v2']` holds data only (no functions); `sessionStorage['hms-demo-session']` holds the user.
- [ ] Two windows of the same browser stay in sync (a change in one appears in the other without a refresh).
- [ ] Changing the system date to tomorrow and reloading reseeds automatically.
- [ ] `Reset demo data` restores the seed in every open tab.

**Seed sanity** (on a fresh reset; these figures were verified against the original by running its seed)
- [ ] Counts: 24 rooms, 48 guests, 47 reservations, 7 tasks, 8 audit entries, 30 history days. The next booking code is `SH-24858`, the next POS check is `#1043`, and the first invoice is `INV-008851`.
- [ ] Daniel Mensah's folio (Room 203) shows **₦163,776** due at check-out.
- [ ] Unassigned bookings: Yusuf Danjuma (arrives today), James Okafor (today+1), Mariam Yusuf (today+2).
- [ ] Room 304 OOO; 103, 104, 204, 303, 205 and 306 dirty; 307 inspected.
- [ ] Today: arrivals are Folake Adebayo (307, VIP), Tobi Akinola (104, not ready), Aisha Abubakar (206) and Yusuf Danjuma (unassigned). Departures are Daniel Mensah (203, owes a balance), Sarah Whitfield (302) and Ibrahim Musa (106).
- [ ] The guests list shows `Possible duplicates` = 2 (Chiamaka Nwosu ×2) and `Blacklisted` = 1 (Peter Adamu).
- [ ] Rate calendar: Standard closed on today+6 and today+7; `Trade fair week` shaded today+5 to today+9; Executive special rate ₦95k tomorrow; `Min 2n` for DLX/EXS on today+5.

**Rules**
- [ ] Moving a booking onto an occupied room is refused, with a red row flash and the `Move blocked` toast.
- [ ] The new-reservation modal shows `Double booking prevented` when you pick a booked room.
- [ ] As Tunde, booking Peter Adamu is blocked; as Adaeze it's a logged warning.
- [ ] Checking out Daniel Mensah is blocked until paid. A split payment works. Voiding as Tunde with a wrong PIN fails and `2580` works. Check-out issues `INV-008851` (the first invoice after a reset), dirties Room 203 and adds a housekeeping task.
- [ ] Completing Grace's Room 104 task flips the front desk's `Not ready` to `Ready` in the other window without a refresh.
- [ ] A POS `Post to room` to 307 with surname `Adebayo` (after Folake is checked in) appears on her folio as a Restaurant charge.
- [ ] Booking on `/book` with `DIRECT10` applies 10% off and increments its use count. The booking appears in the calendar's Unassigned lane with a Paystack payment.
- [ ] Changing a base rate or day price is reflected on `/book` after refresh.
- [ ] Ticking `Reports` for Front office in Settings makes Reports appear in Tunde's sidebar. Turning off void approval removes the PIN prompt. Renaming the hotel updates the sidebar, invoice and booking site.
- [ ] As Tunde, `/reports` shows `Not available for your role`.
- [ ] The reports CSV and guest JSON export download real files. Every action above appears in `/audit` with the right person and time.



For the payment feature, use paystack, and simulate it to continue. so it shows up in payments and where it's supposed to show up so the system doesn't break.

the color theme for this project should be #EFBA0A and white, not green. you can add any color that aligns well with this colour theme. it must look aesthetically pleasing and modern, with a 5 star hotel look and feel. it must not look like AI slop.
use gmail smtp for the email configuration. ensure everything works as it is supposed to work.

make sure the site loads very fast, and doesn't consume a lot of ram, hangs up the device it's on.

mobile responsiveness is a crucial checkpoint for this application. ensure that is factored in and properly reviewed.

make sure the site is responsive at all viewpoints

break everything into a to do list, and do it systematically, ticking off every box, 

when you're done, review, and iterate again.

the document scope has also been attached for better context and clarity.


for the client facing website, you're to build 5 different pages...
Home, About Us, Our Services, Rooms, Contact Us

Now note, this is not a sales demo anymore, you are actually building the real thing, everything

!!IMPORTANT: Before you start anything, ask me 50 deep crucial questions about this project for deeper clarity