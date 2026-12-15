# ARJUN HAIRCUT — Live Queue (অর্জুন হেয়ারকাট)

Mobile-first salon queue app. Customers scan a QR code, see the live queue, and book a queue
number with just a name + mobile number. No accounts, no app, no login.

- **Language:** Bangla is the default; an **EN / বাংলা** switcher sits in the top-right corner (choice is remembered per device)
- **Fonts:** self-hosted via `@fontsource` — Noto Sans Bengali (body + numerals), Noto Serif Bengali (display), Inter + Cormorant Garamond (English). No external font request, no FOUT; Bangla numerals use Noto Sans Bengali so `১` and `০` stay clearly distinct
- **Phone for staff:** the admin dashboard fetches `GET /api/q?action=admin_queue`, which adds `phone` to each booking (tap to call). The public queue endpoint still never returns phone numbers
- **Walk-in with barber choice:** the admin "Add Walk-in" form has a barber dropdown (Auto — least busy, or pick a specific active barber); the API accepts `barber_id` on `walkin`
- **Queue flow:** the front of the queue is **always In Service** — the lowest waiting number is auto-promoted when nobody is being served, and the next waiting customer auto-promotes as soon as the current service is completed
- **ETA slots:** one shared queue — slot 1 starts at the current service start time, every following waiting customer gets the next slot (`+ haircut duration`), shown as an estimated clock time
- **Brand:** `ARJUN HAIRCUT` in English, `অর্জুন হেয়ারকাট` in Bangla; numerals follow the language (০১, ০২ … in Bangla, 01, 02 … in English) with tabular sans digits so `1` never looks like `I`
- **Quick actions:** every active queue card shows **Mark Completed** and **Cancelled**; both ask for the 4-digit staff PIN (default `1234`)
- **Frontend:** React + TypeScript + Tailwind CSS (Vite) — `src/`
- **API:** one serverless function — `api/q.ts` (Vercel Node runtime)
- **Database:** Postgres (Neon) — tables prefixed `salon_` — schema in `scripts/schema.sql`
- **Timezone:** `Asia/Dhaka` for every business-date decision

---

## How it works

| Piece | Detail |
| --- | --- |
| Public page | `/` — stats, live queue, booking, "check my status" by phone |
| Admin | `/#admin` — PIN gate → dashboard (queue control, barbers, duration, QR) |
| Live updates | Client polls `GET /api/q?action=queue` every 3s (pauses when tab hidden, retries on reconnect) |
| Daily reset | Business date = current **Asia/Dhaka** date. The public queue only ever shows today's bookings; old rows stay in the DB forever, new day starts again at `#01` |
| Queue numbers | Allocated inside a Postgres transaction with an advisory lock + `unique (booking_date, queue_number)` → no duplicates under simultaneous bookings |
| Barber distribution | On every booking, the active barber with the **lowest estimated workload** gets the customer |
| Workload | Remaining minutes of the in-service haircut + `duration × waiting customers` for that barber |
| ETA | Per barber, replay the remaining queue with the configured haircut duration (default 30 min) |
| Duplicate guard | Same phone number + same business day (non-cancelled) is rejected with the existing queue number |
| Privacy | The API never returns phone numbers. Public sees queue #, display name, barber, ETA, status only |

### Booking rules (Asia/Dhaka)
- Salon opens **8:00 AM**; online booking starts **9:00 AM**; closing **12:00 AM** (midnight)
- Bookings are only for the current business date
- Admin can pause online booking or close the queue at any time (walk-ins still work)

---

## Setup guide

### 1. Change the admin / staff PIN
Open `src/config.ts` and edit:

```ts
export const ADMIN_PIN = '1234';
```

The same PIN unlocks the admin dashboard and confirms the public queue's **Mark Completed /
Cancelled** quick actions.

Commit → push to `main` → Vercel redeploys automatically. The PIN is checked on the page (frontend
only) and the admin session stays unlocked until the tab is closed or **Logout** is pressed.

> ⚠️ **Security note:** this PIN is a convenience lock, not real security. It lives in the website
> code and anyone inspecting the source can read it. It keeps walk-up customers out of the admin
> screen. Don't reuse a PIN you use anywhere else, and don't store sensitive data in the app.

### 2. Rename the three barbers
Admin dashboard (`/#admin`) → **Barbers** → type the new name in the field and tap outside (blur) to
save. Toggle **Active / Inactive** beside each barber. At least one barber always stays active.

### 3. Change the haircut duration
Admin dashboard → **Haircut Duration** → pick **30 min**, **45 min**, or type a custom number of
minutes and tap **Set custom**. Durations are used for ETAs and barber workload immediately.

### 4. Pause / resume bookings
Admin dashboard → **Pause online booking** toggles new online bookings on/off. **Close queue for
today** stops new bookings completely for the day (customers still see the live queue). Walk-in
customers can always be added from **Add Walk-in**.

### 5. Publish the website
Vercel project `arjun-haircut`, production branch `main`, environment variable:
- `DATABASE_URL` — Postgres connection string (Neon)

Pushing to `main` auto-deploys. To set up from scratch:

```bash
npm install
npm run db:init        # applies scripts/schema.sql (idempotent) — needs DATABASE_URL
npm run build
```

### 6. Generate and print the QR code
Admin dashboard → **QR Code** section → **Download PNG** (saves `o-for-haircut-queue-qr.png`) or
**Print QR** (opens a print-ready sheet). The QR always points at the current public homepage URL.

---

## Local development

```bash
npm install
cp .env.local.example .env.local   # then paste DATABASE_URL
npm run db:init                    # create tables + seed 3 barbers + settings
npm run dev                        # Vite on :5173 (API needs the serverless runtime)
```

API logic is tested directly against the real database:

```bash
npm run test:api
```

The test script covers: sequential numbers, 3-barber distribution, least-loaded selection,
simultaneous bookings, duplicate-phone rejection, start/complete/skip/restore/cancel, manual
reassignment, queue reordering, lookup, settings, barber rename/deactivate, walk-in while paused.

## Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Vercel (Production + Preview + Development) | Neon Postgres connection string |

## Database tables (`scripts/schema.sql`)

- `salon_customers` — id, name, phone, created_at
- `salon_barbers` — id, name, is_active, created_at (seeded: Barber 1/2/3)
- `salon_bookings` — id, customer_id, booking_date, queue_number, assigned_barber_id, status,
  estimated_start_time, booked_at, service_started_at, completed_at, cancelled_at
  - `unique (booking_date, queue_number)`
- `salon_settings` — single row (id = 1): opening_time, booking_start_time, closing_time,
  default_service_duration, booking_enabled, salon_timezone, queue_closed

## API (single function: `/api/q?action=…`)

| Method | action | Body | Notes |
| --- | --- | --- | --- |
| GET | `queue` | — | full public queue state + settings + stats |
| POST | `book` | `{name, phone}` | creates booking, auto-assigns barber |
| POST | `lookup` | `{phone}` | today's booking for that phone |
| POST | `start` / `complete` / `skip` / `restore` / `cancel` | `{booking_id}` | admin actions |
| POST | `reassign` | `{booking_id, barber_id}` | admin |
| POST | `swap` | `{a_id, b_id}` | reorder two waiting customers |
| POST | `walkin` | `{name, phone?}` | admin walk-in (ignores booking window) |
| POST | `barber_update` | `{barber_id, name?, is_active?}` | admin |
| POST | `settings` | `{default_service_duration?, booking_enabled?, queue_closed?}` | admin |
