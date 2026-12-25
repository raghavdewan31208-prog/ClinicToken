# NoWait Clinic — Manual & End-to-End Testing Checklist

Run through these checks in **Demo Mode** (`npm run dev`, no `.env`) and again once **Supabase Mode** keys are added.

## 1. Patient Booking (`/`) & Session Hours
- [ ] **Session-aware status (IST):** During 10:00 AM–1:00 PM and 6:00–9:00 PM IST clinic shows `Open`; outside those hours shows `Closed` with next session start time in English and Hindi, and disables normal booking.
- [ ] **Clinic card & summary:** Clinic name, doctor, area, today's sessions, `"Last updated"` IST time, estimate basis (`patients ahead × avg min`), current token, waiting count, and wait range appear immediately.
- [ ] **Trust & contact layer:** Full clinic address, Google Maps link (if set), phone, credentials placeholder, fee note, emergency disclaimer, FAQ, `/privacy`, and `/terms` render cleanly in both English and Hindi.
- [ ] **Explicit opt-in:** WhatsApp/SMS update opt-in checkbox works and records opt-in on the token.
- [ ] **Form validation (English & Hindi):** Empty name, 1-char name, invalid mobile (e.g. `12345`, `5123456789`) show inline errors in the active language.
- [ ] **Indian mobile normalization:** Entering `+91 98765-43210` or `09876543210` succeeds and normalizes cleanly.
- [ ] **Double-submit prevention:** Rapid double click on `Get My Token` creates only 1 token.
- [ ] **Duplicate active mobile:** Re-submitting `9000000005` (or another active number) blocks creating a new token and shows a button to open the existing tracking page.
- [ ] **Re-book after completion/cancel/no-show:** After cancelling or completing a token, the same mobile can book a new sequential token.

## 2. Live Patient Tracking (`/track/:trackingId`)
- [ ] **Privacy & display:** Huge token number, first name only, visit type, and status (`Waiting`, `You're Next`, `In Consultation`, `Completed`, `Skipped`, `No-show`, `Cancelled`). No other patient's details appear.
- [ ] **Estimates & guidance:** Shows current token, patients ahead, wait range, turn clock time in `Asia/Kolkata` 12-hour AM/PM, and arrival guidance (`Please reach by ...` vs `You can wait at home for now`).
- [ ] **Cross-tab live sync (Demo Mode):** Open tracking in Tab B, update queue from `/reception` in Tab A — Tab B updates immediately without manual reload.
- [ ] **Doctor pause + delay notice:** When Doctor pauses consultation and posts a delay notice, Tracking hides numeric estimates and shows `"Queue is paused — estimates will update when it resumes"` plus the notice.
- [ ] **Cancel token:** Clicking `Cancel my token` asks confirmation, transitions to `Cancelled`, and offers `Book a new token`.
- [ ] **Skipped state:** Shows clear instructions to contact reception + one-tap WhatsApp re-queue request link.
- [ ] **Invalid tracking link:** `/track/nonexistent-uuid` shows friendly not-found screen with link back to booking and leaks nothing.
- [ ] **Day rollover:** Entries from an earlier `clinic_date` (Asia/Kolkata) do not appear in today's queue; opening an old tracking ID shows `"This token was for <date>"`.

## 3. Reception Dashboard (`/reception`)
- [ ] **Contextual primary action:** Shows `Call Next` (when idle + waiting), `Complete #X & Call Next (#Y)` (with confirmation naming both tokens), `Mark Done` (when queue empty), or disabled when paused/empty.
- [ ] **Masked mobile:** Shows `98XXXXXX10`; reveals full number only after clicking `Reveal`.
- [ ] **12-second Undo:** After `Complete & Call Next`, `Skip`, `No-show`, `Priority`, or `Re-queue`, clicking `Undo` in the toast restores exact prior statuses/timestamps without duplicating token numbers.
- [ ] **Priority ordering:** Marking a waiting patient `Emergency Priority` moves them ahead of normal waiting patients; `Remove Priority` restores normal order.
- [ ] **Skip & Re-queue:** Skipped patient moves to `Skipped & No-show` tab; `Re-queue` moves them to the END of the normal waiting group.
- [ ] **Add Walk-in:** Walk-in with blank mobile succeeds and disables WhatsApp button with clear tooltip; walk-in joins same sequential token counter.
- [ ] **Search & tabs:** `Waiting`, `Completed`, `Skipped & No-show` counts stay accurate; search filters by token, name, or mobile.
- [ ] **Pause Bookings toggle:** Disables `/` booking form while allowing reception to continue calling existing waiting patients.
- [ ] **Reset Demo:** Visible only in Demo Mode; confirmation restores exact 8 seeded patients.

## 4. Doctor Controls (`/doctor`) & QR Poster (`/poster`)
- [ ] **Session open/close & break controls:** Doctor can switch `Auto Schedule` / `Force Open Session` / `Force Close`, and start `15 / 30 / 45 min` quick breaks.
- [ ] **Avg consult minutes (3–30):** Stepper updates patient wait estimates immediately; today summary shows doctor default vs rolling avg basis once >= 3 consultations complete.
- [ ] **Delay notice & Clinic profile editor:** Save/preset/clear within 120 chars; edit address, Maps URL, phone, clinic WhatsApp number, credentials, and fee note without code changes; export daily CSV report.
- [ ] **QR poster (`/poster`):** Uses `VITE_PUBLIC_APP_URL` when configured, displays `"Demo QR — do not print for live use"` warning on localhost, encodes exact URL, and prints on 1 A4 page.

## 5. Responsive (360px / 390px / 430px), Auth & Privacy
- [ ] **Mobile (`360px`, `390px`, `430px`) & Desktop (`1280px`):** Zero horizontal scroll on patient, reception, doctor, poster, privacy, and terms pages; sticky primary action on mobile reception; >=44px touch targets.
- [ ] **Live Mode auth & privacy:** Public header/footer hide Reception/Doctor/Poster links; unauthenticated `/reception`, `/doctor`, `/poster` redirect to `/login`; `doctor` role cannot open `/reception` and vice versa; `Reveal` logs `mobile_revealed` audit event.
- [ ] **Offline banner:** Going offline in Demo Mode shows informational banner while local actions still work; in Supabase Mode disables queue-changing actions cleanly.
- [ ] **Supabase Mode (when `.env` configured):** Unauthenticated `/reception` or `/doctor` redirects to `/login`; `anon` direct `SELECT` on `queue_entries` fails via RLS; duplicate active mobile rejected by Postgres; Sign out works.
