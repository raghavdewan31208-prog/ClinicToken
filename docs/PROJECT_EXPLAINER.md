# NoWait Clinic — Simple English Project Explainer

This guide is written so you (Raghav) can confidently explain every piece of **NoWait Clinic** in an interview or viva without relying on jargon.

---

## 1. The Problem We Solve
In most small neighbourhood clinics in India, patients arrive without knowing the queue length and sit in a crowded waiting room for 1–2 hours. Receptionists manage paper slips, get interrupted constantly with *"mera number kab aayega?"*, and doctors have no quick way to tell waiting patients about a 15-minute delay.

NoWait Clinic replaces paper slips with one shared digital queue where online bookings and walk-ins sit in the same line.

---

## 2. User Flows
1. **Patient (`/`, `/track/:trackingId`):**
   - Scans a clinic QR poster or opens `/` on their phone.
   - Enters Name, 10-digit Indian mobile, and Visit Type (`First Visit` / `Follow-up` / `Report Review` / `Other`).
   - Gets redirected to a private unguessable link (`/track/<uuid>`) showing their Token `#`, Patients Ahead, Wait Range, Estimated Turn Clock Time (IST), and whether to wait at home or head to the clinic.
   - Can switch the entire patient UI between English and Hindi (Devanagari), cancel while waiting, or open a pre-filled WhatsApp message.
2. **Receptionist (`/reception`):**
   - Sees top metrics, the current patient card (with masked phone `98XXXXXX10` revealed only on tap), and one contextual primary button (`Call Next`, `Complete & Call Next`, or `Mark Done`).
   - Can add walk-ins (mobile optional), mark `Emergency Priority`, `Skip` or `No-show`, `Re-queue` skipped patients to the end of normal waiting, send pre-filled WhatsApp updates, search/filter today's queue, pause new bookings, or **Undo** any queue mistake for 12 seconds.
3. **Doctor (`/doctor`):**
   - Can pause/resume consultation (without cancelling tokens or blocking bookings), adjust average consultation minutes (`3–30`), post/clear a short delay notice (with English & Hindi presets), and check today's summary.

---

## 3. Architecture (Why One Logic Layer Powers Two Modes)
The key architectural decision is **separating business math from storage**:
- `src/lib/queueLogic.ts` and `src/lib/timeUtils.ts` contain **pure functions** — they take data in and return new data out, with zero React, zero `localStorage`, and zero Supabase imports.
- `src/context/QueueContext.tsx` acts like an adapter:
  - In **Demo Mode** (no Supabase keys), it reads/writes `localStorage` (`nowait-clinic-demo-v1`) and syncs across browser tabs using `BroadcastChannel` + `storage` events.
  - In **Live Mode** (Supabase keys present), it calls PostgreSQL RPC functions and subscribes to Supabase Realtime.
- Because both modes follow the exact same rules and TypeScript interfaces (`src/types.ts`), pages stay simple and never duplicate queue-ordering logic.

---

## 4. Data Model (6 Tables in `supabase/schema.sql`)
1. `clinics` — Clinic name, doctor name, speciality, area, timings.
2. `clinic_settings` — `bookings_open`, `queue_paused`, `delay_notice`, `avg_consult_minutes`.
3. `profiles` — Links a Supabase Auth staff user (`id`) to their `clinic_id` and `role` (`reception`, `doctor`, or `admin`).
4. `queue_entries` — One row per patient token (`id` is the secret tracking UUID; `clinic_date` scopes each day; `token_number` is sequential per day; `is_priority`, `priority_at`, `queued_at` drive service order).
5. `queue_events` — Audit log recording every booking, call, skip, no-show, cancel, re-queue, setting change, and undo.
6. `daily_counters` — Stores `(clinic_id, clinic_date, last_token)` so token numbers increment atomically per day and reset to `1` on a new day.

---

## 5. Worked Queue Logic Example
Suppose **Sunrise Family Clinic** has `avg_consult_minutes = 8` (and `< 3` consultations finished today so the doctor default `8 min` applies):
- Token `#4` (`Neha`) is `in_consultation`.
- Waiting patients in raw token order are:
  - Token `#5` (`Amit`, normal, booked `10:05 AM`)
  - Token `#6` (`Kavita`, normal walk-in, booked `10:10 AM`)
  - Token `#7` (`Mohan`, **Emergency Priority** marked at `10:16 AM`)
  - Token `#3` (`Vikram`, was skipped earlier and **Re-queued** at `10:20 AM`)
- **Service Order:** Priority patients always go first (`#7`), then normal patients sorted by `queued_at` (`#5`, `#6`, and finally `#3` because re-queueing resets `queued_at` to `10:20 AM`!).
  - Order: **`#7 -> #5 -> #6 -> #3`**
- **Patients ahead of Token `#5` (`Amit`):**
  - `#7` is ahead in the waiting list (`1`), plus `#4` is currently in consultation (`1`), so `patients_ahead = 2`.
- **Wait Range for `#5`:**
  - `estimate = 2 × 8 = 16 min`
  - `low = round(16 × 0.8) = 13 min`, `high = round(16 × 1.2) + 2 = 21 min` -> **`13–21 min`**
  - If now is `10:25 AM IST`: `estimated_turn = 10:41 AM`, `arrival_guidance = 10:41 AM - 10 min = 10:31 AM` (`"Please reach the clinic by 10:31 AM"`).

---

## 6. Privacy & Security Decisions
1. **Why `anon` cannot `SELECT` `queue_entries`:** If public users could query `queue_entries` directly via REST, anyone with the public `anon` key could dump every patient's name and phone number. Instead, RLS blocks `anon` completely, and patients call `SECURITY DEFINER` RPCs (`create_token`, `get_tracking`, `get_public_clinic_state`, `update_entry_status` for `cancel` only).
2. **Why tracking uses UUIDs instead of `/track/5`:** Token `#5` is guessable (`1, 2, 3...`). Using a random 128-bit UUID makes it impossible to guess someone else's tracking URL, and `get_tracking` returns only that patient's first name.
3. **Why public Realtime doesn't use Postgres Changes:** Subscribing `anon` to Postgres `queue_entries` changes would require opening `SELECT` RLS on patient rows. Instead, staff updates trigger a non-PII broadcast (`clinic_id`, `current_token`, `waiting_count`) plus a 10-second RPC poll, so tracking pages refresh safely without exposing any patient row.
4. **Why phone numbers are masked on Reception:** Staff only see `98XXXXXX10` on screen unless they explicitly tap `Reveal` to call the patient.

---

## 7. Hardest Parts & Limitations
- **Keeping `bookings_open` and `queue_paused` independent:** Reception must be able to stop new bookings at closing time while still finishing existing patients, and the doctor must be able to pause consultations for an emergency while keeping already-booked tokens intact.
- **Undo vs Database Constraints:** Undoing `Complete & Call Next` flips two rows at once (`#7` back to `waiting` and `#4` back to `in_consultation`). In SQL (`undo_queue_action`), because a partial unique index strictly allows only one `in_consultation` row, we update rows leaving `in_consultation` *before* rows returning to `in_consultation`.
- **Timezone Safety:** Even if a user's laptop or Vercel server runs in UTC, `getKolkataDateString` uses `Intl.DateTimeFormat` with `timeZone: 'Asia/Kolkata'` so midnight rollovers happen at 12:00 AM IST, not 12:00 AM UTC (which would be 5:30 AM IST!).
- **Limitations:** Demo Mode works inside one browser only; WhatsApp buttons open pre-filled chats rather than auto-sending via paid WhatsApp Business APIs.

---

## 8. 10 Likely Interview Questions & Short Honest Answers

1. **Why did you use `SECURITY DEFINER` RPCs instead of letting the frontend insert directly into `queue_entries`?**  
   Because sequential token numbering, duplicate-mobile checks, and preventing fake priority flags must run atomically on the server. Direct table inserts from the browser could leak other patients' rows or collide under concurrent bookings.

2. **How do you prevent two patients from getting the same token number at the exact same second?**  
   In Supabase, `create_token` upserts `daily_counters` (`ON CONFLICT DO UPDATE SET last_token = last_token + 1`) inside a transaction alongside a unique index `(clinic_id, clinic_date, token_number)`.

3. **How do you stop someone from booking two active tokens with `+91 9876543210` and `9876543210`?**  
   Both the frontend validator and the Postgres `normalize_indian_mobile` function strip spaces, dashes, and `+91`/`0` prefixes down to 10 digits before checking the partial unique index `(clinic_id, clinic_date, mobile) WHERE mobile IS NOT NULL AND status IN ('waiting', 'in_consultation')`.

4. **Why does a re-queued skipped patient go to the end instead of getting their old number's place?**  
   Because keeping their old slot would push back patients who arrived on time and are already waiting. Updating `queued_at` to `now` puts them fairly at the end of the normal group while keeping their original `token_number` for clarity.

5. **How does live update work on patient tracking without exposing other patients' names in Realtime?**  
   Patients subscribe to a public Realtime broadcast channel containing only `clinic_id`, `current_token`, and `waiting_count`, plus a 10-second polling fallback. When notified, the browser calls `get_tracking(uuid)` which returns only that patient's first name and aggregate numbers.

6. **How did you make Demo Mode work across two tabs without a backend?**  
   Demo state lives in `localStorage` under a versioned key (`nowait-clinic-demo-v1`). Whenever one tab saves an update, it fires a `BroadcastChannel` message (with a `window` `storage` event fallback) so the tracking tab immediately reloads.

7. **Why separate `src/lib/queueLogic.ts` from React components?**  
   Pure functions are easy to unit-test with Vitest without rendering UI or mocking Supabase, and keeping math out of JSX guarantees Demo Mode and Supabase Mode show identical wait ranges and ordering.

8. **What happens if a patient opens a tracking link from yesterday?**  
   Every queue entry carries `clinic_date` in `Asia/Kolkata`. If `entry.clinic_date !== today`, `buildTrackingView` and `get_tracking` flag `is_previous_day = true`, omit today's ahead count, and show `"This token was for <date>"` with a button to book for today.

9. **Why do you show a wait *range* (e.g. `13–21 min`) instead of a single exact minute?**  
   Consultations vary naturally. Showing an honest `0.8x` to `1.2x + 2` range sets realistic expectations, and once 3 consultations finish today we switch from the doctor's default to a clamped (`3–30 min`) rolling average of the last 10 consultations.

10. **What was the trickiest bug or edge case you thought about?**  
    Running `Complete & Call Next` Undo against Postgres's `one_in_consultation` unique index: if you update rows in the wrong order, Postgres rejects having two temporary `in_consultation` rows. Splitting the restore into two passes (revert away from `in_consultation` first, then restore the prior `in_consultation` row) keeps the invariant valid at every step.
