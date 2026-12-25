# NoWait Clinic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` and `superpowers:test-driven-development` for pure logic. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, working, mobile-first MVP of NoWait Clinic — a live digital token and queue system for small clinics in India supporting both zero-backend Demo Mode and secure Supabase Mode.

**Architecture:** All queue-ordering, patients-ahead, wait-range, arrival-guidance, day-rollover, duplicate-detection, and undo rules live in pure TypeScript functions in `src/lib/queueLogic.ts` and `src/lib/timeUtils.ts` with strict TDD unit tests. A unified store/context (`src/context/QueueContext.tsx`) abstracts Demo Mode (`localStorage` + `BroadcastChannel` + `storage` events) and Supabase Mode (Postgres RPCs + Auth/RLS + privacy-safe Realtime broadcast + 10s polling) behind identical domain types (`src/types.ts`) so pages stay thin and deterministic.

**Tech Stack:** React 19, Vite, TypeScript, Tailwind CSS, React Router, Lucide React icons, `qrcode`, `@supabase/supabase-js`, Vitest, React Testing Library, jsdom, Vercel (`vercel.json`), PWA manifest + minimal app-shell Service Worker.

**Spec:** Approved NoWait Clinic specification (`Antigravity Prompt v2 — NoWait Clinic`).

## Global Constraints

- Repository/package name: `nowait-clinic` in a single project folder.
- Tagline (Hindi): `"Token ghar se, wait bina line ke."` | Tagline (English): `"Take your token from home. Arrive when it's your turn."`
- Scope: One clinic, one doctor queue. No payments, prescriptions, medical records, multi-clinic admin, automatic WhatsApp sending, or analytics charts.
- Clean, beginner-understandable code with comments explaining *why* on non-obvious rules (queue ordering, token sequencing, privacy, undo).
- Design bar: warm off-white background (`#FAF8F5`), deep teal primary (`#0F766E`), dark slate text (`#1E293B`), amber only for priority/warning, red only for destructive/no-show. Lucide icons only (never emojis). WCAG AA contrast, 360px mobile-first, `prefers-reduced-motion` support.
- All time calculations in `Asia/Kolkata`, 12-hour AM/PM format regardless of browser timezone.
- Bilingual Hindi (Devanagari, natural wording) + English on all patient-facing pages, errors, and statuses.
- Strict separation of `bookings_open`, `queue_paused`, `delay_notice`, and `avg_consult_minutes`.
- Never invent user experience, pilot clinics, revenue, or fake Supabase/deployment verification. Never hardcode secrets.

## Review Focus

1. **Indian mobile normalization (`+91`, spaces, leading `0`, invalid digits)**: pasting `+91 98765-43210` or `09876543210` must normalize to `9876543210`, match duplicate active tokens, and reject digits not starting with `6–9`.
2. **Midnight boundary in non-IST browser timezone**: at `2026-12-25T19:00:00Z` (`2026-12-26 00:30 AM IST`), `clinic_date` must roll over to `2026-12-26`, reset token sequence to `1`, and mark prior-day tracking IDs as expired for today.
3. **Undo atomicity and one-in-consultation invariant**: undoing `Complete & Call Next` must simultaneously revert the new `in_consultation` entry to `waiting` and the completed entry to `in_consultation` without duplicating token numbers or leaving two patients `in_consultation`.
4. **Decoupled pause states**: pausing bookings disables `/ ` booking while keeping `Call Next` active; pausing consultation blocks `Call Next` on `/reception` and replaces numeric wait estimates on `/track/:id` with `"Queue is paused"` while keeping active status visible.
5. **Privacy on public tracking & invalid IDs**: `/track/:trackingId` must only show the token holder's first name and aggregate queue stats; unknown UUIDs, numeric token queries, or other patients' data must never leak.

## Assumptions & Recorded Decisions

- **Workspace location**: Created at `C:\Users\ragha\.gemini\antigravity\scratch\nowait-clinic` since no workspace was initially open.
- **`Closed` clinic status derivation**: Derived cleanly from the two approved settings flags without adding unrequested columns: `bookings_open && !queue_paused` → `open`; `!bookings_open && !queue_paused` → `bookings_paused`; `bookings_open && queue_paused` → `queue_paused`; `!bookings_open && queue_paused && activeCount === 0` → `closed` (if active patients remain while both are off, consultation stays `queue_paused` and bookings remain disabled).
- **Privacy-safe patient updates in Supabase Mode**: Staff mutations trigger a non-PII Realtime broadcast (`clinic_id`, `current_token`, `waiting_count`, `updated_at`) on `clinic-public:<clinic_id>`, paired with a 10-second RPC polling fallback on patient pages. Staff dashboards use Supabase Postgres Changes on `queue_entries` and `clinic_settings`.
- **PWA caching**: Minimal custom `public/sw.js` caches only app-shell assets and explicitly bypasses all API, RPC, auth, and non-GET requests so patient/tracking responses are never cached.
- **No live Supabase keys in this environment**: `supabase/schema.sql`, `.env.example`, and Supabase client/RPC integration will be completely implemented and verified by type-check/build/code review, and clearly marked as awaiting user Supabase credentials for live database execution.

---

## Milestones & Tasks

### Milestone 1 — Foundation + Demo Mode Core

- [ ] **Task 1.1: Project Scaffold, Tooling & Design System**
  - **Files:** `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`, `src/main.tsx`, `src/types.ts`, `.env.example`, `.gitignore`, `vercel.json`, `public/manifest.webmanifest`, `public/icon.svg`, `public/sw.js`
  - **Verification:** `npm.cmd run build` and `npx.cmd tsc --noEmit` succeed with clean TypeScript config and Vitest ready.

- [ ] **Task 1.2: Time Utilities (`src/lib/timeUtils.ts`) — Strict TDD**
  - **Files:** `src/lib/timeUtils.ts`, `src/lib/timeUtils.test.ts`
  - **Interfaces:** `getKolkataDateString(date?: Date): string`, `formatKolkataTime(isoOrDate: string | Date): string`, `formatKolkataDate(dateStr: string): string`, `addMinutes(isoOrDate: string | Date, minutes: number): Date`, `minutesBetween(startIso: string, endIso: string): number`, `formatDurationMinutes(minutes: number): string`
  - **Tests (RED → GREEN):** IST conversion across UTC midnight boundary (`18:35Z` → next IST date), 12-hour `AM/PM` formatting, `addMinutes`, non-negative duration rounding.

- [ ] **Task 1.3: Queue Logic (`src/lib/queueLogic.ts`) — Strict TDD**
  - **Files:** `src/lib/queueLogic.ts`, `src/lib/queueLogic.test.ts`
  - **Interfaces:** `normalizePatientName`, `normalizeIndianMobile`, `validateBookingInput`, `deriveClinicStatus`, `sortWaitingEntries`, `getActiveInConsultation`, `getTodayEntries`, `computeEffectiveAvgMinutes`, `getPatientsAhead`, `computeWaitRange`, `computeArrivalGuidance`, `computeExpectedFinish`, `bookTokenInState`, `callNextInState`, `transitionEntryInState`, `undoActionInState`, `updateSettingsInState`, `buildTrackingView`, `buildDoctorSummary`
  - **Tests (RED → GREEN):**
    - Service order (priority by `priority_at`, then normal by `queued_at`, re-queued skipped at end of normal group)
    - Patients ahead (with and without someone in consultation; `0` for current; `null` for terminal/skipped)
    - Wait range & arrival guidance (`ahead = 0` → `"You're next"`, `arrival >= now`, close vs far)
    - Call Next (with current patient, without current, empty queue, blocked when paused)
    - Skip / no-show / cancel / re-queue / priority transitions & invalid transitions
    - Duplicate active mobile detection (`+91`/spaces normalization, walk-in without mobile exempt, re-booking after completion/cancel/no-show allowed)
    - Effective average (default `< 3` completed vs rolling last 10 completed clamped `3–30`)
    - Day rollover token reset to `1` and prior-day tracking handling
    - Undo restoring exact statuses/timestamps/priority keys without resurrecting token numbers or breaking one-in-consultation

- [ ] **Task 1.4: Seed Data, WhatsApp Helpers, i18n & Demo Store**
  - **Files:** `src/data/demoSeed.ts`, `src/lib/whatsapp.ts`, `src/lib/whatsapp.test.ts`, `src/lib/i18n.ts`, `src/lib/demoStore.ts`, `src/context/QueueContext.tsx`
  - **Details:** Deterministic 8-patient seed for Sunrise Family Clinic (2 completed, 1 in consultation, 4 waiting incl. 1 priority + mix online/walk-in, 1 skipped) using today's IST date; `localStorage` under `nowait-clinic-demo-v1`; `BroadcastChannel` + `storage` event sync; Undo stack with >=10s toast expiry; offline detection.

### Milestone 2 — Patient Flow

- [ ] **Task 2.1: Shared Chrome, Offline Banner, Status Badges, Toasts & Dialogs**
  - **Files:** `src/components/Header.tsx`, `src/components/Footer.tsx`, `src/components/OfflineBanner.tsx`, `src/components/StatusBadge.tsx`, `src/components/ToastContainer.tsx`, `src/components/ConfirmDialog.tsx`

- [ ] **Task 2.2: Patient Booking Page (`/`) & Bilingual Validation**
  - **Files:** `src/pages/BookingPage.tsx`, `src/pages/BookingPage.test.tsx`
  - **Details:** Clinic card with 4 separate statuses, live summary strip, booking form with mobile keyboard & `+91` stripping, duplicate active token banner with link to existing `/track/:id`, disabled state when bookings paused or closed, full EN/HI toggle with persisted preference.

- [ ] **Task 2.3: Private Patient Tracking Page (`/track/:trackingId`) & NotFoundPage**
  - **Files:** `src/pages/TrackingPage.tsx`, `src/pages/TrackingPage.test.tsx`, `src/pages/NotFoundPage.tsx`
  - **Details:** Big token number, first name only, status meaning, ahead count, wait range, turn time, arrival guidance, pause replacement message, delay notice, live updates + manual refresh, honest WhatsApp link (`wa.me`), Cancel with confirmation (waiting only), Skipped guidance, previous-day handling, invalid ID safe fallback.

### Milestone 3 — Staff Flow

- [ ] **Task 3.1: Reception Dashboard (`/reception`)**
  - **Files:** `src/pages/ReceptionPage.tsx`, `src/components/TokenCard.tsx`, `src/components/QueueList.tsx`, `src/components/WalkInForm.tsx`, `src/pages/ReceptionPage.test.tsx`
  - **Details:** Top stats, current patient card with click-to-reveal masked mobile, contextual primary button (`Call Next`, `Complete & Call Next` with dual-token confirmation, `Mark Done`, disabled when empty or paused with reason), Skip/No-show with confirmation, 12-second Undo toast, exact service order list with row actions + WhatsApp update links (disabled if no mobile), tabs (`Waiting` / `Completed` / `Skipped & No-show`) + search, Walk-in form, Pause/Resume Bookings toggle, Reset Demo (Demo Mode only), sticky mobile primary CTA.

- [ ] **Task 3.2: Doctor Controls (`/doctor`) & Printable QR Poster (`/poster`)**
  - **Files:** `src/pages/DoctorPage.tsx`, `src/pages/PosterPage.tsx`, `src/lib/qrCode.ts`, `src/lib/qrCode.test.ts`
  - **Details:** Consultation Start/Pause/Resume, avg minutes stepper (`3–30`), delay notice editor (120 chars max) + EN/HI quick presets, today summary (showing rolling vs default basis only here), printable A4 QR poster with `qrcode` matrix test verifying decoded URL matches booking URL + clean print CSS.

### Milestone 4 — Supabase Mode & Security

- [ ] **Task 4.1: Complete Postgres Schema, RLS & RPCs (`supabase/schema.sql`)**
  - **Files:** `supabase/schema.sql`
  - **Details:** 6 tables, constraints, partial unique active mobile index, locked `search_path` `SECURITY DEFINER` RPCs (`create_token`, `get_tracking`, `get_public_clinic_state`, `call_next`, `update_entry_status`, `undo_queue_action`, `update_clinic_settings`), strict RLS (no `anon` direct SELECT on patient rows), Realtime publication for staff tables, seed clinic + commented staff auth setup instructions.

- [ ] **Task 4.2: Frontend Supabase Client, Staff Auth (`/login`) & Live Mode Switching**
  - **Files:** `src/lib/supabaseClient.ts`, `src/pages/LoginPage.tsx`, `src/components/ProtectedStaffRoute.tsx`, `src/context/QueueContext.tsx`
  - **Details:** Mode detection via `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`, typed mappers to shared domain types, auth session persistence + role fetch + sign-out, staff Realtime + patient privacy-safe broadcast + 10s polling fallback, friendly RPC error mapping, explicit error + retry UI when configured Supabase is unreachable (no silent demo fallback), offline action locks in Supabase Mode.

### Milestone 5 — Hardening & Browser Verification

- [ ] **Task 5.1: Accessibility, PWA, Performance & Code Review**
  - **Checks:** Labels on all inputs, `aria-label` on icon buttons, WCAG AA contrast, `prefers-reduced-motion`, per-route `<title>` & Open Graph tags, bundle size check, self/subagent code review of full diff and fixes.

- [ ] **Task 5.2: Full Automated & Browser Verification**
  - **Checks:** `npx.cmd tsc --noEmit`, `npm.cmd test`, `npm.cmd run build`, live preview server tested via browser subagent at `360x800` (mobile) and `1280x800` (desktop) covering every user flow in Section 11 item 10, including two-tab cross-tab sync and zero console errors.

### Milestone 6 — Documentation & Final Polish

- [ ] **Task 6.1: Documentation Deliverables & Verified Plan Update**
  - **Files:** `README.md`, `docs/PROJECT_EXPLAINER.md`, `docs/RESUME_AND_LINKEDIN.md`, `docs/TESTING_CHECKLIST.md`, `docs/IMPLEMENTATION_PLAN.md`
  - **Details:** Complete honest docs with Mermaid diagram, 10 interview Q&As, worked queue-logic example, verified resume bullets & 60s demo script, manual QA checklist, and commit per milestone in local git without pushing.
