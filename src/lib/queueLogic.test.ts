import { describe, expect, it } from 'vitest';
import {
  bookTokenInState,
  buildDoctorSummary,
  buildTrackingView,
  callNextInState,
  computeArrivalGuidance,
  computeEffectiveAvgMinutes,
  computeExpectedFinish,
  computeWaitRange,
  deriveClinicStatus,
  getPatientsAhead,
  maskMobile,
  normalizeIndianMobile,
  recordMobileRevealInState,
  sortWaitingEntries,
  transitionEntryInState,
  undoActionInState,
  validateBookingInput,
} from './queueLogic';
import type { Clinic, ClinicSettings, DemoState, QueueEntry } from '../types';

const CLINIC_ID = '11111111-1111-4111-8111-111111111111';
const TODAY = '2026-12-25';
const BASE_NOW = new Date('2026-12-25T07:00:00.000Z'); // 12:30 PM IST (inside morning session)

function makeClinic(): Clinic {
  return {
    id: CLINIC_ID,
    name: 'Sunrise Family Clinic',
    doctor_name: 'Dr. A. Sharma',
    speciality: 'General Physician',
    area: 'Ghaziabad',
    timings: '10:00 AM–1:00 PM and 6:00–9:00 PM',
    full_address: 'Placeholder Address, Ghaziabad',
    maps_url: '',
    clinic_phone: '',
    clinic_whatsapp: '',
    doctor_credentials: 'MBBS (Placeholder)',
    consultation_fee_note: 'Paid at clinic desk',
    emergency_disclaimer: 'In an emergency, visit nearest hospital.',
    created_at: '2026-12-25T04:00:00.000Z',
  };
}

function makeSettings(overrides: Partial<ClinicSettings> = {}): ClinicSettings {
  return {
    clinic_id: CLINIC_ID,
    bookings_open: true,
    queue_paused: false,
    session_override: 'auto',
    break_duration_minutes: null,
    delay_notice: '',
    avg_consult_minutes: 8,
    updated_at: '2026-12-25T04:30:00.000Z',
    updated_by: null,
    ...overrides,
  };
}

function makeEntry(overrides: Partial<QueueEntry> & { id: string; token_number: number }): QueueEntry {
  return {
    clinic_id: CLINIC_ID,
    clinic_date: TODAY,
    patient_name: `Patient ${overrides.token_number}`,
    mobile: `900000000${overrides.token_number}`.slice(0, 10),
    visit_type: 'first_visit',
    source: 'online',
    status: 'waiting',
    is_priority: false,
    priority_at: null,
    whatsapp_opt_in: false,
    queued_at: `2026-12-25T05:0${overrides.token_number}:00.000Z`,
    booked_at: `2026-12-25T05:0${overrides.token_number}:00.000Z`,
    consultation_started_at: null,
    consultation_ended_at: null,
    created_at: `2026-12-25T05:0${overrides.token_number}:00.000Z`,
    updated_at: `2026-12-25T05:0${overrides.token_number}:00.000Z`,
    ...overrides,
  };
}

function makeState(entries: QueueEntry[], settingsOverrides: Partial<ClinicSettings> = {}): DemoState {
  const maxToken = entries
    .filter((e) => e.clinic_date === TODAY)
    .reduce((max, e) => Math.max(max, e.token_number), 0);

  return {
    version: 1,
    clinic: makeClinic(),
    settings: makeSettings(settingsOverrides),
    entries,
    events: [],
    daily_counters: maxToken > 0 ? { [`${CLINIC_ID}:${TODAY}`]: maxToken } : {},
  };
}

describe('input normalization and validation', () => {
  it('normalizes pasted Indian mobile numbers with +91, spaces, hyphens, or leading 0', () => {
    expect(normalizeIndianMobile('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianMobile('919876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('  70123 45678 ')).toBe('7012345678');
    expect(normalizeIndianMobile('5123456789')).toBeNull();
    expect(normalizeIndianMobile('98765')).toBeNull();
  });

  it('validates patient name length after trimming extra spaces', () => {
    const res = validateBookingInput({
      patientName: '   A  ',
      mobile: '9876543210',
      visitType: 'first_visit',
    });
    expect(res.valid).toBe(false);
    expect(res.errors.patientName).toBe('too_short');

    const ok = validateBookingInput({
      patientName: '  Rohan   Verma ',
      mobile: '+91 98765 43210',
      visitType: 'follow_up',
    });
    expect(ok.valid).toBe(true);
    expect(ok.normalized.patientName).toBe('Rohan Verma');
    expect(ok.normalized.mobile).toBe('9876543210');
  });

  it('masks mobile numbers for reception view', () => {
    expect(maskMobile('9876543210')).toBe('98XXXXXX10');
    expect(maskMobile(null)).toBe('—');
  });
});

describe('clinic status derivation (session-aware)', () => {
  it('derives Open, Closed, Bookings Paused, and Queue Paused across IST sessions and overrides', () => {
    const morningNow = new Date('2026-12-25T05:00:00.000Z'); // 10:30 AM IST
    const lunchNow = new Date('2026-12-25T09:00:00.000Z'); // 2:30 PM IST
    const eveningNow = new Date('2026-12-25T13:30:00.000Z'); // 7:00 PM IST
    const nightNow = new Date('2026-12-25T16:30:00.000Z'); // 10:00 PM IST

    expect(deriveClinicStatus(makeSettings({ bookings_open: true, queue_paused: false }), 2, morningNow)).toBe('open');
    expect(deriveClinicStatus(makeSettings({ bookings_open: true, queue_paused: false }), 2, eveningNow)).toBe('open');
    expect(deriveClinicStatus(makeSettings({ bookings_open: false, queue_paused: false }), 2, morningNow)).toBe('bookings_paused');
    expect(deriveClinicStatus(makeSettings({ bookings_open: true, queue_paused: true }), 2, morningNow)).toBe('queue_paused');
    expect(deriveClinicStatus(makeSettings({ bookings_open: true, queue_paused: false }), 2, lunchNow)).toBe('closed');
    expect(deriveClinicStatus(makeSettings({ bookings_open: true, queue_paused: false }), 2, nightNow)).toBe('closed');
    expect(deriveClinicStatus(makeSettings({ session_override: 'force_open' }), 0, lunchNow)).toBe('open');
    expect(deriveClinicStatus(makeSettings({ session_override: 'force_closed' }), 2, morningNow)).toBe('closed');
  });

  it('blocks online token booking outside active sessions unless force_open', () => {
    const lunchNow = new Date('2026-12-25T09:00:00.000Z'); // 2:30 PM IST
    const state = makeState([]);

    const blocked = bookTokenInState(
      state,
      { patientName: 'Rohan Verma', mobile: '9876543210', visitType: 'first_visit', source: 'online' },
      lunchNow
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.code).toBe('OUTSIDE_SESSION');
    }

    const forced = bookTokenInState(
      makeState([], { session_override: 'force_open' }),
      {
        patientName: 'Rohan Verma',
        mobile: '9876543210',
        visitType: 'first_visit',
        source: 'online',
        whatsappOptIn: true,
      },
      lunchNow
    );
    expect(forced.ok).toBe(true);
    if (forced.ok) {
      expect(forced.entry.whatsapp_opt_in).toBe(true);
    }
  });
});

describe('mobile reveal audit logging', () => {
  it('allows reception/admin to reveal mobile and logs mobile_revealed event, while blocking doctor-only role', () => {
    const e1 = makeEntry({ id: 'e1', token_number: 1, mobile: '9876543210' });
    const state = makeState([e1]);

    const denied = recordMobileRevealInState(state, { entryId: 'e1', actorRole: 'doctor' }, BASE_NOW);
    expect(denied.ok).toBe(false);

    const allowed = recordMobileRevealInState(state, { entryId: 'e1', actorRole: 'reception' }, BASE_NOW);
    expect(allowed.ok).toBe(true);
    if (!allowed.ok) return;
    expect(allowed.mobile).toBe('9876543210');
    expect(allowed.state.events.some((ev) => ev.event_type === 'mobile_revealed')).toBe(true);
  });
});

describe('service ordering and patients ahead', () => {
  it('orders emergency priority by priority_at first, then normal in queued_at/token order, with re-queued at the end', () => {
    const e1 = makeEntry({ id: 'e1', token_number: 1, queued_at: '2026-12-25T04:30:00.000Z' });
    const e2 = makeEntry({
      id: 'e2',
      token_number: 2,
      is_priority: true,
      priority_at: '2026-12-25T04:45:00.000Z',
      queued_at: '2026-12-25T04:32:00.000Z',
    });
    const e3 = makeEntry({
      id: 'e3',
      token_number: 3,
      is_priority: true,
      priority_at: '2026-12-25T04:40:00.000Z',
      queued_at: '2026-12-25T04:34:00.000Z',
    });
    // Re-queued skipped patient originally token 0/earlier now has newer queued_at
    const e4 = makeEntry({
      id: 'e4',
      token_number: 0,
      queued_at: '2026-12-25T05:30:00.000Z',
      booked_at: '2026-12-25T04:10:00.000Z',
    });

    const ordered = sortWaitingEntries([e1, e2, e3, e4], TODAY);
    expect(ordered.map((e) => e.id)).toEqual(['e3', 'e2', 'e1', 'e4']);
  });

  it('calculates patients ahead with and without someone in consultation, and null for terminal/skipped', () => {
    const current = makeEntry({ id: 'curr', token_number: 3, status: 'in_consultation' });
    const w1 = makeEntry({ id: 'w1', token_number: 4, queued_at: '2026-12-25T05:01:00.000Z' });
    const w2 = makeEntry({
      id: 'w2',
      token_number: 5,
      is_priority: true,
      priority_at: '2026-12-25T05:05:00.000Z',
      queued_at: '2026-12-25T05:02:00.000Z',
    });
    const skipped = makeEntry({ id: 'sk', token_number: 2, status: 'skipped' });

    expect(getPatientsAhead([current, w1, w2, skipped], 'curr', TODAY)).toBe(0);
    expect(getPatientsAhead([current, w1, w2, skipped], 'w2', TODAY)).toBe(1);
    expect(getPatientsAhead([current, w1, w2, skipped], 'w1', TODAY)).toBe(2);
    expect(getPatientsAhead([current, w1, w2, skipped], 'sk', TODAY)).toBeNull();

    // Without someone in consultation
    expect(getPatientsAhead([w1, w2], 'w2', TODAY)).toBe(0);
    expect(getPatientsAhead([w1, w2], 'w1', TODAY)).toBe(1);
  });
});

describe('wait range, arrival guidance, and expected finish', () => {
  it('computes wait range including ahead = 0 (You are next)', () => {
    expect(computeWaitRange(0, 8)).toEqual({
      low: 0,
      high: 2,
      estimate: 0,
      is_next: true,
    });
    expect(computeWaitRange(3, 8)).toEqual({
      low: 19,
      high: 31,
      estimate: 24,
      is_next: false,
    });
  });

  it('computes arrival guidance minus 10 min clamped to not earlier than now', () => {
    const farTurn = new Date('2026-12-25T07:45:00.000Z'); // +45m from BASE_NOW
    const farGuidance = computeArrivalGuidance(farTurn, BASE_NOW);
    expect(farGuidance.reach_by).toBe('2026-12-25T07:35:00.000Z');
    expect(farGuidance.is_close).toBe(false);

    const immediateTurn = new Date('2026-12-25T07:05:00.000Z'); // +5m from BASE_NOW
    const closeGuidance = computeArrivalGuidance(immediateTurn, BASE_NOW);
    expect(closeGuidance.reach_by).toBe(BASE_NOW.toISOString());
    expect(closeGuidance.is_close).toBe(true);
  });

  it('computes expected finish time from waiting + in_consultation', () => {
    const entries = [
      makeEntry({ id: 'c', token_number: 1, status: 'in_consultation' }),
      makeEntry({ id: 'w1', token_number: 2, status: 'waiting' }),
      makeEntry({ id: 'w2', token_number: 3, status: 'waiting' }),
      makeEntry({ id: 'done', token_number: 0, status: 'completed' }),
    ];
    const finish = computeExpectedFinish(entries, TODAY, 10, BASE_NOW);
    // (1 + 2) * 10 = 30 min
    expect(finish.toISOString()).toBe('2026-12-25T07:30:00.000Z');
  });
});

describe('effective average consultation minutes', () => {
  it('uses doctor default when fewer than 3 completed consultations with durations exist', () => {
    const entries = [
      makeEntry({
        id: '1',
        token_number: 1,
        status: 'completed',
        consultation_started_at: '2026-12-25T05:00:00.000Z',
        consultation_ended_at: '2026-12-25T05:12:00.000Z',
      }),
      makeEntry({
        id: '2',
        token_number: 2,
        status: 'completed',
        consultation_started_at: '2026-12-25T05:15:00.000Z',
        consultation_ended_at: '2026-12-25T05:27:00.000Z',
      }),
    ];
    expect(computeEffectiveAvgMinutes(entries, TODAY, 8)).toEqual({
      minutes: 8,
      basis: 'doctor_default',
      sample_count: 2,
    });
  });

  it('uses rolling average of last 10 completed durations clamped to 3–30 when >= 3 exist', () => {
    const fastEntries = [1, 2, 3].map((n) =>
      makeEntry({
        id: `f${n}`,
        token_number: n,
        status: 'completed',
        consultation_started_at: `2026-12-25T05:0${n}:00.000Z`,
        consultation_ended_at: `2026-12-25T05:0${n + 1}:00.000Z`, // 1 min each
      })
    );
    expect(computeEffectiveAvgMinutes(fastEntries, TODAY, 8)).toEqual({
      minutes: 3, // clamped at 3 min
      basis: 'rolling',
      sample_count: 3,
    });

    // 11 entries: first is 45m (outside last 10), last 10 are 12m each
    const eleven: QueueEntry[] = [
      makeEntry({
        id: 'old',
        token_number: 1,
        status: 'completed',
        consultation_started_at: '2026-12-25T04:00:00.000Z',
        consultation_ended_at: '2026-12-25T04:45:00.000Z',
      }),
      ...Array.from({ length: 10 }, (_, idx) => {
        const start = new Date(Date.UTC(2026, 11, 25, 5, idx * 15, 0));
        const end = new Date(start.getTime() + 12 * 60_000);
        return makeEntry({
          id: `r${idx}`,
          token_number: idx + 2,
          status: 'completed',
          consultation_started_at: start.toISOString(),
          consultation_ended_at: end.toISOString(),
        });
      }),
    ];
    expect(computeEffectiveAvgMinutes(eleven, TODAY, 8)).toEqual({
      minutes: 12,
      basis: 'rolling',
      sample_count: 10,
    });
  });
});

describe('Call Next, transitions, invalid transitions, duplicate rule, rollover & undo', () => {
  it('Call Next handles with current patient, without current patient, paused, and empty queue', () => {
    const w1 = makeEntry({ id: 'w1', token_number: 1, status: 'waiting' });
    const w2 = makeEntry({ id: 'w2', token_number: 2, status: 'waiting' });
    const initial = makeState([w1, w2]);

    // Without current patient
    const step1 = callNextInState(initial, {}, BASE_NOW);
    expect(step1.ok).toBe(true);
    if (!step1.ok) return;
    expect(step1.completedEntry).toBeNull();
    expect(step1.calledEntry?.id).toBe('w1');
    expect(step1.calledEntry?.status).toBe('in_consultation');

    // With current patient -> atomically completes w1 and starts w2
    const t2 = new Date(BASE_NOW.getTime() + 5 * 60_000);
    const step2 = callNextInState(step1.state, {}, t2);
    expect(step2.ok).toBe(true);
    if (!step2.ok) return;
    expect(step2.completedEntry?.id).toBe('w1');
    expect(step2.completedEntry?.status).toBe('completed');
    expect(step2.calledEntry?.id).toBe('w2');
    expect(step2.calledEntry?.status).toBe('in_consultation');

    // Mark Done when queue empty
    const t3 = new Date(BASE_NOW.getTime() + 10 * 60_000);
    const step3 = callNextInState(step2.state, {}, t3);
    expect(step3.ok).toBe(true);
    if (!step3.ok) return;
    expect(step3.completedEntry?.id).toBe('w2');
    expect(step3.calledEntry).toBeNull();

    // Empty queue & no current -> NOTHING_TO_CALL
    const step4 = callNextInState(step3.state, {}, t3);
    expect(step4.ok).toBe(false);
    if (!step4.ok) {
      expect(step4.code).toBe('NOTHING_TO_CALL');
    }

    // Blocked when queue is paused and waiting patients exist
    const pausedState = makeState([w1], { queue_paused: true });
    const pausedCall = callNextInState(pausedState, {}, BASE_NOW);
    expect(pausedCall.ok).toBe(false);
    if (!pausedCall.ok) {
      expect(pausedCall.code).toBe('QUEUE_PAUSED');
    }
  });

  it('handles skip, re-queue to end, no-show, cancel, and blocks invalid transitions', () => {
    const c1 = makeEntry({ id: 'c1', token_number: 1, status: 'in_consultation' });
    const w2 = makeEntry({ id: 'w2', token_number: 2, status: 'waiting', queued_at: '2026-12-25T05:02:00.000Z' });
    const w3 = makeEntry({ id: 'w3', token_number: 3, status: 'waiting', queued_at: '2026-12-25T05:03:00.000Z' });
    const state = makeState([c1, w2, w3]);

    // Cannot cancel someone in_consultation
    const badCancel = transitionEntryInState(state, { entryId: 'c1', action: 'cancel', actor: 'patient' }, BASE_NOW);
    expect(badCancel.ok).toBe(false);

    // Skip w2
    const skipped = transitionEntryInState(state, { entryId: 'w2', action: 'skip', actor: 'reception' }, BASE_NOW);
    expect(skipped.ok).toBe(true);
    if (!skipped.ok) return;
    expect(skipped.entry.status).toBe('skipped');

    // Cannot priority a skipped entry
    const badPrio = transitionEntryInState(skipped.state, { entryId: 'w2', action: 'priority', actor: 'reception' }, BASE_NOW);
    expect(badPrio.ok).toBe(false);

    // Re-queue w2 -> goes to end of normal waiting queue AFTER w3
    const tLater = new Date('2026-12-25T07:15:00.000Z');
    const requeued = transitionEntryInState(skipped.state, { entryId: 'w2', action: 'requeue', actor: 'reception' }, tLater);
    expect(requeued.ok).toBe(true);
    if (!requeued.ok) return;
    expect(requeued.entry.status).toBe('waiting');
    const waitingOrder = sortWaitingEntries(requeued.state.entries, TODAY);
    expect(waitingOrder.map((e) => e.id)).toEqual(['w3', 'w2']);

    // Cancel w3 (waiting -> cancelled) then cannot no_show it
    const cancelled = transitionEntryInState(requeued.state, { entryId: 'w3', action: 'cancel', actor: 'patient' }, tLater);
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    const badNoShow = transitionEntryInState(cancelled.state, { entryId: 'w3', action: 'no_show', actor: 'reception' }, tLater);
    expect(badNoShow.ok).toBe(false);
  });

  it('blocks duplicate active mobile and allows re-booking after completion/cancel/no-show, exempting walk-ins without mobile', () => {
    const state = makeState([]);

    const first = bookTokenInState(
      state,
      { patientName: 'Asha Devi', mobile: '9876543210', visitType: 'first_visit', source: 'online' },
      BASE_NOW
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.status).toBe('created');
    expect(first.entry.token_number).toBe(1);

    // Duplicate formatted differently (+91) returns existing token
    const dup = bookTokenInState(
      first.state,
      { patientName: 'Asha Devi', mobile: '+91 98765-43210', visitType: 'follow_up', source: 'online' },
      BASE_NOW
    );
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.status).toBe('duplicate');
    expect(dup.entry.id).toBe(first.entry.id);
    expect(dup.entry.token_number).toBe(1);

    // Walk-in without mobile works and increments token to 2
    const walkIn = bookTokenInState(
      dup.state,
      { patientName: 'Walk-in Guest', mobile: null, visitType: 'other', source: 'walk_in', actor: 'reception' },
      BASE_NOW
    );
    expect(walkIn.ok).toBe(true);
    if (!walkIn.ok) return;
    expect(walkIn.entry.token_number).toBe(2);

    // Cancel token 1 -> same mobile may book again and gets token 3 (never reuses 1)
    const cancelled = transitionEntryInState(
      walkIn.state,
      { entryId: first.entry.id, action: 'cancel', actor: 'patient' },
      BASE_NOW
    );
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;

    const rebook = bookTokenInState(
      cancelled.state,
      { patientName: 'Asha Devi', mobile: '9876543210', visitType: 'first_visit', source: 'online' },
      BASE_NOW
    );
    expect(rebook.ok).toBe(true);
    if (!rebook.ok) return;
    expect(rebook.status).toBe('created');
    expect(rebook.entry.token_number).toBe(3);
  });

  it('resets token numbering on Asia/Kolkata day rollover and flags previous-day tracking links', () => {
    const yesterdayEntry = makeEntry({
      id: 'y1',
      token_number: 14,
      clinic_date: '2026-12-24',
      status: 'waiting',
      mobile: '9876543210',
    });
    const state = makeState([yesterdayEntry]);

    const todayBooked = bookTokenInState(
      state,
      { patientName: 'Fresh Today', mobile: '9876543210', visitType: 'first_visit', source: 'online' },
      BASE_NOW
    );
    expect(todayBooked.ok).toBe(true);
    if (!todayBooked.ok) return;
    // Same mobile allowed on new day, token starts at 1
    expect(todayBooked.entry.token_number).toBe(1);
    expect(todayBooked.entry.clinic_date).toBe(TODAY);

    const oldTracking = buildTrackingView(
      todayBooked.state.clinic,
      todayBooked.state.settings,
      todayBooked.state.entries,
      'y1',
      BASE_NOW
    );
    expect(oldTracking?.is_previous_day).toBe(true);
    expect(oldTracking?.patients_ahead).toBeNull();
  });

  it('undo restores exact previous statuses and timestamps without breaking one-in-consultation or reusing tokens', () => {
    const c1 = makeEntry({
      id: 'c1',
      token_number: 1,
      status: 'in_consultation',
      consultation_started_at: '2026-12-25T06:50:00.000Z',
    });
    const w2 = makeEntry({ id: 'w2', token_number: 2, status: 'waiting' });
    const state = makeState([c1, w2]);

    const next = callNextInState(state, { actor: 'reception' }, BASE_NOW);
    expect(next.ok).toBe(true);
    if (!next.ok) return;

    const undone = undoActionInState(next.state, next.snapshot, { actor: 'reception' }, BASE_NOW);
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;

    const restoredC1 = undone.state.entries.find((e) => e.id === 'c1');
    const restoredW2 = undone.state.entries.find((e) => e.id === 'w2');
    expect(restoredC1?.status).toBe('in_consultation');
    expect(restoredC1?.consultation_ended_at).toBeNull();
    expect(restoredW2?.status).toBe('waiting');
    expect(restoredW2?.consultation_started_at).toBeNull();
    expect(undone.state.events.some((ev) => ev.event_type === 'undo')).toBe(true);
  });

  it('builds doctor summary with effective avg basis and counts', () => {
    const entries = [
      makeEntry({ id: 'c', token_number: 3, status: 'in_consultation' }),
      makeEntry({ id: 'w', token_number: 4, status: 'waiting' }),
      makeEntry({ id: 'n', token_number: 2, status: 'no_show' }),
    ];
    const summary = buildDoctorSummary(makeSettings({ queue_paused: true }), entries, BASE_NOW);
    expect(summary.waiting_count).toBe(1);
    expect(summary.in_consultation_token).toBe(3);
    expect(summary.no_show_count).toBe(1);
    expect(summary.excludes_pause_duration).toBe(true);
    expect(summary.effective_avg.basis).toBe('doctor_default');
  });
});
