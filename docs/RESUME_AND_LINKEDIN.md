# NoWait Clinic — Resume & LinkedIn Kit

> All statements below reflect only implemented and verified capabilities of this MVP/demo project.

---

## Resume Bullets (Pick 3)

- Built **NoWait Clinic**, a mobile-first bilingual (English & Hindi) clinic token and live queue web app using **React, TypeScript, Tailwind CSS, and React Router**, uniting online bookings and walk-in patients into one sequential daily queue.
- Architected a pure-TypeScript queue engine (`src/lib/queueLogic.ts`, `src/lib/timeUtils.ts`) enforcing `Asia/Kolkata` daily token resets, priority/re-queue ordering, rolling consultation averages, and atomic 12-second undo with unit tests in **Vitest** and **React Testing Library**.
- Designed a zero-backend **Demo Mode** (`localStorage` + `BroadcastChannel` cross-tab live sync) alongside a production **Supabase** schema (`supabase/schema.sql`) with Row Level Security, `SECURITY DEFINER` RPCs, partial unique indexes for duplicate-mobile prevention, and privacy-safe live tracking.

---

## LinkedIn Project Section

**Project Title:** NoWait Clinic — Bilingual Digital Token & Live Queue System  
**Description:**  
A lightweight digital queue web app built for small clinics in India (*"Token ghar se, wait bina line ke"*). Patients book tokens from home without creating accounts, track live turn estimates and arrival guidance in English or Hindi (Devanagari), and cancel if plans change. Reception manages walk-ins, emergency priority, skip/re-queue, pre-filled WhatsApp updates, and 12-second undo, while doctors can pause consultations, adjust average consultation minutes, and broadcast delay notices. Includes a self-contained Demo Mode with cross-tab sync and a Row-Level-Security Supabase PostgreSQL backend design.

**Skills to Tag:**  
`React` · `TypeScript` · `Tailwind CSS` · `PostgreSQL` · `Supabase` · `Vitest` · `Responsive Web Design` · `Row Level Security`

---

## 60-Second Demo Script

1. **Patient Booking (`/`):** *"Patients scan a clinic QR poster or open NoWait Clinic on their phone—zero login needed, full English/Hindi toggle. Let's book a token for Rohan (`9876543210`)."* -> Submit -> lands on `/track/<uuid>` showing Token `#9`, patients ahead, honest wait range, and arrival guidance.
2. **Duplicate Protection (`/`):** *"If someone accidentally submits the same number again, NoWait Clinic prevents double tokens and links straight back to their active tracking page."*
3. **Reception Live Sync (`/reception` alongside tracking tab):** *"In the Reception dashboard, Token #4 is currently in consultation and Emergency Priority Token #7 is first in line. When I click Complete & Call Next and confirm, the patient tracking tab updates live—and if reception makes a mistake, Undo restores everything for 12 seconds."*
4. **Doctor Controls (`/doctor`):** *"If the doctor steps away for an emergency, they pause consultation or tap a Hindi/English delay preset. Immediately, the tracking page replaces exact wait estimates with 'Queue is paused' plus the doctor's notice."*
5. **QR Poster (`/poster`):** *"Clinics can print this one-page bilingual A4 QR poster directly for their waiting desk."*

---

## Launch Post Draft

> Just finished building **NoWait Clinic** (*"Token ghar se, wait bina line ke"*) — a portfolio MVP exploring how small neighbourhood clinics in India can cut waiting-room crowding without complex hospital software.
>
> What I focused on keeping simple:
> - **Patient booking & private UUID tracking** in both **English and Hindi (Devanagari)**, with honest wait ranges and arrival guidance
> - **Reception dashboard** combining online tokens and walk-ins, emergency priority, skip/re-queue, masked phone privacy, one-tap `wa.me` updates, and a **12-second Undo** safety net
> - **Doctor controls** for pausing consultations, adjusting average minutes, and posting delay notices
> - **Dual architecture:** an instant browser-local **Demo Mode** (with cross-tab sync) and a **Supabase Postgres** schema using `SECURITY DEFINER` RPCs and Row Level Security so public users can never read other patients' rows
>
> Still an MVP portfolio project (not yet piloted in a live clinic), and building the queue math + database invariants with Vitest taught me a lot about timezone rollovers, state transitions, and privacy-by-design. Feedback welcome!
