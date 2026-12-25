# NoWait Clinic

**"Token ghar se, wait bina line ke."**  
*"Take your token from home. Arrive when it's your turn."*

A live digital token and queue system for small clinics in India — patients book from home, track their turn live, and arrive near their turn instead of waiting in a crowded room, while reception and the doctor manage the same queue from simple dashboards.

---

## Current Status

- **Stage:** Working MVP / Portfolio Project (Demo Mode works out of the box with zero backend; Supabase Mode schema, RLS policies, RPCs, and client integration are implemented and ready to connect to a live Supabase project).
- **Honest disclaimer:** Not currently deployed to any real clinic. No claimed live clinic pilots, patient volume, or automated messaging.

---

## Problem & Solution

**The Problem:** Small clinics in India mostly rely on walk-ins and paper tokens. Patients spend 1–2 hours in crowded waiting rooms repeatedly asking reception when their turn will come, while reception has no live view of skips, delays, or expected finish time.

**The Solution:** NoWait Clinic puts online bookings and walk-in patients into one sequential daily queue. Patients get a private UUID tracking link with live patients-ahead counts, honest wait ranges, and arrival guidance (`"Please reach by ..."` vs `"You can wait at home for now"`), in both **English** and **Hindi (Devanagari)**.

---

## Features by User

### Patient (`/` & `/track/:trackingId`, `/privacy`, `/terms`)
- **Session-aware booking:** Clinic operates during **10:00 AM–1:00 PM** and **6:00–9:00 PM IST**. Outside active sessions, normal online booking is disabled (advance off-hours booking is intentionally blocked to keep wait estimates honest) and the next session start time is shown in English + Hindi.
- **Zero-friction mobile booking:** Name, 10-digit Indian mobile (`+91`/spaces stripped automatically), visit type, and explicit WhatsApp/SMS opt-in checkbox — no account or login required.
- **Duplicate protection:** Re-submitting an active mobile returns a friendly link to the existing tracking page instead of creating a second token.
- **Live private tracking:** Shows big token number, first name only (labelled for privacy), current token, patients ahead, wait range with `"Last updated"` IST timestamp & formula note, arrival guidance, called-turn alert banner, and update delivery timeline.
- **Full Hindi / English toggle:** Covers booking labels, validation errors, `aria-label`s, statuses, FAQ, and trust pages. Persists preference locally.
- **Trust & contact layer:** Full clinic address, optional Google Maps directions link, phone, doctor credentials placeholder, fee note, FAQ, privacy policy (`/privacy`), terms & emergency disclaimer (`/terms`).
- **Self-cancellation & WhatsApp link:** Cancel while waiting (with confirmation) or open `wa.me/<clinic-number>` with a pre-filled token message when configured.

### Receptionist (`/reception` — `reception` or `admin` role in Live Mode)
- **Contextual primary action:** Automatically switches between `Call Next (Token #N)`, `Complete #C & Call Next (Token #N)` (with dual-token confirmation), `Mark Done`, or a clear disabled message when paused/empty.
- **12-second Undo toast:** Reverts Call Next, Done, Skip, No-show, Priority, or Re-queue cleanly without reusing token numbers.
- **Walk-in intake & Emergency Priority:** Walk-ins (with optional mobile, inline field validation, and WhatsApp opt-in) join the same daily sequence; emergency priority patients move ahead in priority order.
- **Audited mobile reveal:** Patient mobiles are masked (`98XXXXXX10`) by default; `Reveal` requires `reception`/`admin` role and logs a `mobile_revealed` audit event.

### Doctor (`/doctor` — `doctor` or `admin` role) & QR Poster (`/poster` — authenticated staff in Live Mode)
- **Session open/close override:** Switch between `Auto Schedule` (`10–1 / 6–9 IST`), `Force Open Session`, and `Force Close`.
- **Consultation pause/resume & quick breaks:** Stops reception from calling the next patient without cancelling tokens, with `15 / 30 / 45 min` break presets.
- **Average consultation time stepper (3–30 min):** Updates wait estimates immediately; switches to rolling average of up to the last 10 completed consultations once at least 3 finish today.
- **Clinic profile editor & daily CSV export:** Edit address, Maps URL, phone, clinic WhatsApp number, credentials placeholder, and fee note without code changes; export today's summary CSV.
- **Printable A4 QR poster (`/poster`):** Uses `VITE_PUBLIC_APP_URL` when set (never localhost in production) and shows a `"Demo QR — do not print for live use"` warning whenever a localhost URL is detected.

---

## Architecture: Demo Mode vs Supabase Mode

All queue-ordering, wait-range, arrival-guidance, and status-transition rules live in pure TypeScript functions inside `src/lib/queueLogic.ts` and `src/lib/timeUtils.ts`. `src/context/QueueContext.tsx` switches automatically between Demo Mode and Supabase Mode based on environment variables:

```mermaid
flowchart TD
    UI["React Pages (Booking, Tracking, Reception, Doctor, Poster)"] --> Ctx["QueueContext (Unified Store)"]
    Ctx -->|"Pure Rules"| Logic["src/lib/queueLogic.ts + timeUtils.ts"]
    Ctx -->|"Env vars missing: Demo Mode"| Demo["localStorage (nowait-clinic-demo-v1) + BroadcastChannel"]
    Ctx -->|"VITE_SUPABASE_URL & ANON_KEY set: Live Mode"| Supa["src/lib/supabaseClient.ts"]
    Supa -->|"Patients (anon): RPC only"| RPC["Postgres SECURITY DEFINER RPCs (create_token, get_tracking, update_entry_status)"]
    Supa -->|"Staff (authenticated + RLS)"| StaffDB["Postgres Tables + Realtime Subscriptions"]
    StaffDB -->|"Non-PII ping broadcast"| TrackingPing["clinic-public channel + 10s RPC polling"]
```

---

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS, React Router, Lucide React icons
- **QR & Backend Client:** `qrcode`, `@supabase/supabase-js`
- **Testing:** Vitest, React Testing Library, jsdom
- **Database & Auth (Live Mode):** Supabase (PostgreSQL, Row Level Security, `SECURITY DEFINER` RPCs, Supabase Auth, Realtime)
- **Hosting & PWA:** Vercel (`vercel.json`), Web App Manifest + app-shell Service Worker (`public/sw.js`)

---

## Local Setup (Demo Mode — Zero Backend)

```bash
git clone <your-repo-url>
cd nowait-clinic
npm install
npm run dev
```

Open `http://localhost:5173`.

### Useful Scripts
- `npm run dev` — Start local Vite dev server
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm test` — Run all Vitest unit and UI behavior tests
- `npm run build` — Type-check and build production bundle to `dist/`
- `npm run preview` — Preview production build locally

### Demo Mode Notes
- **Single-browser only:** Demo Mode stores state in `localStorage` (`nowait-clinic-demo-v1`) and syncs live across tabs in the *same* browser via `BroadcastChannel` + `storage` events.
- **Seed data:** Pre-populated with fictional **Sunrise Family Clinic (Ghaziabad)**, Dr. A. Sharma, and 8 fictional sample patients (2 completed, 1 skipped, 1 in consultation, 4 waiting including 1 emergency priority).
- **Reset:** Use the **Reset Demo** button (with confirmation) on `/reception` to restore the exact initial sample queue with today's `Asia/Kolkata` date.

---

## Supabase Setup (Live Multi-Device Mode)

1. Create a new project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in Supabase and run the entire contents of [`supabase/schema.sql`](supabase/schema.sql).
   - This creates all 6 tables (`clinics`, `clinic_settings`, `profiles`, `queue_entries`, `queue_events`, `daily_counters`), partial unique indexes, strict RLS policies, `SECURITY DEFINER` RPC functions, Realtime publication, and seeds `Sunrise Family Clinic`.
3. Create staff login user(s) in **Authentication -> Users -> Add user** (email + password).
4. Copy each user's UUID and insert their row into `public.profiles` in the SQL Editor (see the commented snippet at the bottom of `supabase/schema.sql`; role `'admin'` can manage both `/reception` and `/doctor`).
5. Copy `.env.example` to `.env` and fill in your values:

| Variable | Required for Live Mode | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Your Supabase project URL (`https://<project-ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Yes | Your Supabase project `anon` public key |
| `VITE_CLINIC_ID` | Optional | Defaults to seeded `11111111-1111-4111-8111-111111111111` |
| `VITE_CLINIC_WHATSAPP` | Optional | Clinic WhatsApp number with `91` prefix (can also be edited in staff Clinic Settings) |
| `VITE_PUBLIC_APP_URL` | Recommended for prod | Canonical production URL encoded in `/poster` QR (e.g. `https://your-app.vercel.app`) |

### Staff Roles (Live Mode)
- `reception`: Accesses `/reception` and `/poster`, manages queue actions, walk-ins, booking pause toggle, and audited mobile reveal.
- `doctor`: Accesses `/doctor` and `/poster`, manages session open/close, consultation pause/breaks, delay notices, average minutes, and clinic contact details.
- `admin`: Full access across `/reception`, `/doctor`, and `/poster`.
- Public patient headers and footers automatically hide staff links in Live Mode.

> Never commit `.env` or put the `service_role` key in frontend code.

---

## Vercel Deployment

1. Push the repository to GitHub (ensure `.env` is ignored via `.gitignore`).
2. Import the repository into Vercel (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings -> Environment Variables if using Live Mode (or leave them unset to host in Demo Mode).
4. **`vercel.json` explanation:**
   - Rewrites all routes (`/(.*)`) to `/index.html` so React Router deep links (`/track/:trackingId`, `/reception`, `/doctor`, `/poster`) work on direct page refresh.
   - Serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` so Service Worker updates ship promptly, and adds `X-Content-Type-Options: nosniff` + `Referrer-Policy: strict-origin-when-cross-origin`.

---

## Privacy, Security & Limitations

- **Zero medical records:** Collects only patient name, 10-digit mobile number (optional for walk-ins), and visit type.
- **No direct public table access:** In Supabase Mode, the `anon` role has zero `SELECT` permissions on `queue_entries`, `profiles`, `queue_events`, or `daily_counters`. Public pages access data strictly through `get_public_clinic_state`, `create_token`, `get_tracking`, and `update_entry_status` (`cancel` only) RPCs.
- **Private tracking URLs:** Each token gets an unguessable UUID (`id`), and `/track/:id` returns only that patient's first name and aggregate clinic metrics — never other patients' names or phone numbers.
- **Privacy-safe live updates:** Public tracking pings broadcast only `{ clinic_id, current_token, waiting_count, version }` (no patient PII) alongside a 10-second `get_tracking` RPC polling fallback.
- **WhatsApp limitation:** One-tap `wa.me` links open WhatsApp with pre-filled text; the user must tap Send manually. No automated WhatsApp Business API or SMS sending is included.
- **App-shell PWA only:** `public/sw.js` caches static UI shell files and explicitly bypasses all API/RPC/auth calls so stale patient queue data is never served from cache.

---

## Future Scope (Not Built in MVP)

- Multi-clinic / multi-doctor SaaS onboarding and department routing
- Scheduled appointment time slots alongside live walk-in queues
- Automated WhatsApp Business API / SMS / Web Push turn alerts
- Consultation fee / UPI billing integration
- Historical wait-time analytics and multi-day export reports

---

## Screenshots

*Add screenshots of Booking (`/`), Live Tracking (`/track/:id`), Reception (`/reception`), Doctor (`/doctor`), and Printable QR Poster (`/poster`) after capturing locally.*
