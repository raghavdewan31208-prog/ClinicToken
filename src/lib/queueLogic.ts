import type {
  ActorType,
  ArrivalGuidance,
  Clinic,
  ClinicSettings,
  ClinicStatus,
  DemoState,
  DoctorSummary,
  EffectiveAvgResult,
  EntryStatus,
  PublicClinicSummary,
  QueueEntry,
  QueueEvent,
  QueueSource,
  SessionOverride,
  StaffRole,
  TrackingView,
  UndoSnapshot,
  VisitType,
  WaitRange,
} from '../types';
import { addMinutes, getClinicSessionInfo, getKolkataDateString } from './timeUtils';

const VALID_VISIT_TYPES: readonly VisitType[] = [
  'first_visit',
  'follow_up',
  'report_review',
  'other',
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC-4122 v4 UUID for older test/browser environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizePatientName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Strips formatting/country codes so "+91 98765-43210", "09876543210", and
 * "9876543210" all normalize to the same 10-digit Indian mobile key for
 * duplicate detection.
 */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    local = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    local = digits.slice(1);
  }
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

export interface BookingValidationResult {
  valid: boolean;
  errors: {
    patientName?: 'required' | 'too_short' | 'too_long';
    mobile?: 'required' | 'invalid';
    visitType?: 'invalid';
  };
  normalized: {
    patientName: string;
    mobile: string | null;
    visitType: VisitType;
  };
}

export function validateBookingInput(input: {
  patientName: string;
  mobile: string;
  visitType: VisitType;
  mobileRequired?: boolean;
}): BookingValidationResult {
  const errors: BookingValidationResult['errors'] = {};
  const patientName = normalizePatientName(input.patientName);

  if (!patientName) {
    errors.patientName = 'required';
  } else if (patientName.length < 2) {
    errors.patientName = 'too_short';
  } else if (patientName.length > 60) {
    errors.patientName = 'too_long';
  }

  const rawMobile = input.mobile.trim();
  let normalizedMobile: string | null = null;
  if (!rawMobile) {
    if (input.mobileRequired !== false) {
      errors.mobile = 'required';
    }
  } else {
    normalizedMobile = normalizeIndianMobile(rawMobile);
    if (!normalizedMobile) {
      errors.mobile = 'invalid';
    }
  }

  if (!VALID_VISIT_TYPES.includes(input.visitType)) {
    errors.visitType = 'invalid';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      patientName,
      mobile: normalizedMobile,
      visitType: input.visitType,
    },
  };
}

export function maskMobile(mobile: string | null): string {
  if (!mobile || mobile.length < 4) return '—';
  return `${mobile.slice(0, 2)}XXXXXX${mobile.slice(-2)}`;
}

export function getFirstName(fullName: string): string {
  const trimmed = normalizePatientName(fullName);
  if (!trimmed) return 'Patient';
  return trimmed.split(' ')[0];
}

/**
 * Derives clinic status from IST session hours, doctor session override,
 * booking availability, and queue pause state without merging distinct states:
 * - Outside IST session (when session_override === 'auto') or force_closed -> closed
 * - Inside session / force_open + bookings off + queue running -> bookings_paused
 * - Inside session / force_open + queue paused -> queue_paused
 * - Inside session / force_open + both active -> open
 */
export function deriveClinicStatus(
  settings: Pick<ClinicSettings, 'bookings_open' | 'queue_paused'> & {
    session_override?: SessionOverride;
  },
  activeCount: number,
  now: Date = new Date()
): ClinicStatus {
  const override = settings.session_override ?? 'auto';
  if (override === 'force_closed') return 'closed';

  if (override === 'auto') {
    const sessionInfo = getClinicSessionInfo(now);
    if (!sessionInfo.in_session) {
      return 'closed';
    }
  }

  if (!settings.queue_paused && settings.bookings_open) return 'open';
  if (!settings.queue_paused && !settings.bookings_open) return 'bookings_paused';
  if (!settings.bookings_open && activeCount === 0 && override === 'force_open') return 'queue_paused';
  return 'queue_paused';
}

export function getTodayEntries(entries: QueueEntry[], todayDate: string): QueueEntry[] {
  return entries.filter((entry) => entry.clinic_date === todayDate);
}

export function getActiveInConsultation(entries: QueueEntry[], todayDate: string): QueueEntry | null {
  return (
    entries.find(
      (entry) => entry.clinic_date === todayDate && entry.status === 'in_consultation'
    ) ?? null
  );
}

/**
 * Service order:
 * 1. Emergency-priority waiting patients first, ordered by when priority was set.
 * 2. Normal waiting patients next, ordered by queued_at (so re-queued skipped
 *    patients move to the end of the normal group instead of reclaiming old slots).
 * 3. Token number breaks any identical-millisecond timestamp ties.
 */
export function sortWaitingEntries(entries: QueueEntry[], todayDate: string): QueueEntry[] {
  return entries
    .filter((entry) => entry.clinic_date === todayDate && entry.status === 'waiting')
    .slice()
    .sort((a, b) => {
      if (a.is_priority !== b.is_priority) {
        return a.is_priority ? -1 : 1;
      }
      if (a.is_priority && b.is_priority) {
        const pa = a.priority_at ?? a.booked_at;
        const pb = b.priority_at ?? b.booked_at;
        if (pa !== pb) return pa.localeCompare(pb);
        return a.token_number - b.token_number;
      }
      if (a.queued_at !== b.queued_at) {
        return a.queued_at.localeCompare(b.queued_at);
      }
      return a.token_number - b.token_number;
    });
}

/**
 * Uses the rolling average of up to the last 10 completed consultations today
 * once at least 3 valid durations exist, clamped to 3-30 minutes.
 */
export function computeEffectiveAvgMinutes(
  entries: QueueEntry[],
  todayDate: string,
  doctorDefaultMinutes: number
): EffectiveAvgResult {
  const safeDefault = clamp(Math.round(doctorDefaultMinutes), 3, 30);

  const durations = entries
    .filter(
      (e) =>
        e.clinic_date === todayDate &&
        e.status === 'completed' &&
        e.consultation_started_at !== null &&
        e.consultation_ended_at !== null &&
        new Date(e.consultation_ended_at).getTime() >=
          new Date(e.consultation_started_at).getTime()
    )
    .sort((a, b) =>
      (b.consultation_ended_at ?? '').localeCompare(a.consultation_ended_at ?? '')
    )
    .slice(0, 10)
    .map((e) => {
      const startMs = new Date(e.consultation_started_at!).getTime();
      const endMs = new Date(e.consultation_ended_at!).getTime();
      return (endMs - startMs) / 60_000;
    });

  if (durations.length >= 3) {
    const sum = durations.reduce((acc, d) => acc + d, 0);
    return {
      minutes: clamp(Math.round(sum / durations.length), 3, 30),
      basis: 'rolling',
      sample_count: durations.length,
    };
  }

  return {
    minutes: safeDefault,
    basis: 'doctor_default',
    sample_count: durations.length,
  };
}

export function getPatientsAhead(
  entries: QueueEntry[],
  entryId: string,
  todayDate: string
): number | null {
  const target = entries.find((e) => e.id === entryId);
  if (!target || target.clinic_date !== todayDate) return null;
  if (target.status === 'in_consultation') return 0;
  if (target.status !== 'waiting') return null;

  const waiting = sortWaitingEntries(entries, todayDate);
  const idx = waiting.findIndex((e) => e.id === entryId);
  if (idx === -1) return null;

  const hasCurrent = getActiveInConsultation(entries, todayDate) !== null ? 1 : 0;
  return idx + hasCurrent;
}

export function computeWaitRange(patientsAhead: number, effectiveAvgMinutes: number): WaitRange {
  const estimate = Math.max(0, patientsAhead) * effectiveAvgMinutes;
  return {
    low: Math.max(0, Math.round(estimate * 0.8)),
    high: Math.round(estimate * 1.2) + 2,
    estimate,
    is_next: patientsAhead === 0,
  };
}

export function computeArrivalGuidance(estimatedTurnAt: Date, now: Date): ArrivalGuidance {
  const tenMinutesBefore = addMinutes(estimatedTurnAt, -10);
  const reachBy =
    tenMinutesBefore.getTime() < now.getTime() ? new Date(now.getTime()) : tenMinutesBefore;
  const minutesAway = (estimatedTurnAt.getTime() - now.getTime()) / 60_000;
  return {
    reach_by: reachBy.toISOString(),
    is_close: minutesAway <= 20,
  };
}

export function computeExpectedFinish(
  entries: QueueEntry[],
  todayDate: string,
  effectiveAvgMinutes: number,
  now: Date
): Date {
  const waitingCount = sortWaitingEntries(entries, todayDate).length;
  const currentCount = getActiveInConsultation(entries, todayDate) ? 1 : 0;
  return addMinutes(now, (waitingCount + currentCount) * effectiveAvgMinutes);
}

function appendEvent(
  events: QueueEvent[],
  clinicId: string,
  entryId: string | null,
  eventType: string,
  actor: ActorType,
  actorId: string | null,
  metadata: Record<string, unknown>,
  nowIso: string
): QueueEvent[] {
  return [
    ...events,
    {
      id: generateId(),
      clinic_id: clinicId,
      entry_id: entryId,
      event_type: eventType,
      actor,
      actor_id: actorId,
      metadata,
      created_at: nowIso,
    },
  ];
}

export function bookTokenInState(
  state: DemoState,
  params: {
    patientName: string;
    mobile: string | null;
    visitType: VisitType;
    source: QueueSource;
    isPriority?: boolean;
    whatsappOptIn?: boolean;
    actor?: ActorType;
    actorId?: string | null;
  },
  now: Date = new Date()
):
  | { ok: true; status: 'created' | 'duplicate'; entry: QueueEntry; state: DemoState }
  | {
      ok: false;
      code: 'BOOKINGS_PAUSED' | 'CLINIC_CLOSED' | 'OUTSIDE_SESSION' | 'INVALID_INPUT';
      message: string;
    } {
  const todayDate = getKolkataDateString(now);
  const nowIso = now.toISOString();
  const normalizedName = normalizePatientName(params.patientName);

  if (normalizedName.length < 2 || normalizedName.length > 60) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Patient name must be between 2 and 60 characters.',
    };
  }

  let normalizedMobile: string | null = null;
  if (params.mobile !== null && params.mobile.trim() !== '') {
    normalizedMobile = normalizeIndianMobile(params.mobile);
    if (!normalizedMobile) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Mobile number must be 10 digits starting with 6-9.',
      };
    }
  }

  if (params.source === 'online') {
    if (!normalizedMobile) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Mobile number is required for online booking.',
      };
    }

    const override = state.settings.session_override ?? 'auto';
    const sessionInfo = getClinicSessionInfo(now);

    if (override === 'force_closed') {
      return {
        ok: false,
        code: 'CLINIC_CLOSED',
        message: 'Clinic is currently closed by the doctor.',
      };
    }

    if (override === 'auto' && !sessionInfo.in_session) {
      return {
        ok: false,
        code: 'OUTSIDE_SESSION',
        message: `Clinic is outside session hours. Next session opens ${sessionInfo.next_session_label_en}.`,
      };
    }

    if (!state.settings.bookings_open) {
      return {
        ok: false,
        code: 'BOOKINGS_PAUSED',
        message: 'New online bookings are paused.',
      };
    }
  }

  // Enforce duplicate active mobile rule within the same clinic and Asia/Kolkata day.
  if (normalizedMobile) {
    const existing = state.entries.find(
      (entry) =>
        entry.clinic_id === state.clinic.id &&
        entry.clinic_date === todayDate &&
        entry.mobile === normalizedMobile &&
        (entry.status === 'waiting' || entry.status === 'in_consultation')
    );
    if (existing) {
      return {
        ok: true,
        status: 'duplicate',
        entry: existing,
        state,
      };
    }
  }

  const counterKey = `${state.clinic.id}:${todayDate}`;
  const currentMax = Math.max(
    state.daily_counters[counterKey] ?? 0,
    getTodayEntries(state.entries, todayDate).reduce((m, e) => Math.max(m, e.token_number), 0)
  );
  const nextToken = currentMax + 1;
  const isPriority = params.source === 'walk_in' ? Boolean(params.isPriority) : false;

  const newEntry: QueueEntry = {
    id: generateId(),
    clinic_id: state.clinic.id,
    clinic_date: todayDate,
    token_number: nextToken,
    patient_name: normalizedName,
    mobile: normalizedMobile,
    visit_type: params.visitType,
    source: params.source,
    status: 'waiting',
    is_priority: isPriority,
    priority_at: isPriority ? nowIso : null,
    whatsapp_opt_in: Boolean(params.whatsappOptIn),
    queued_at: nowIso,
    booked_at: nowIso,
    consultation_started_at: null,
    consultation_ended_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const actor: ActorType = params.actor ?? (params.source === 'walk_in' ? 'reception' : 'patient');
  const nextEvents = appendEvent(
    state.events,
    state.clinic.id,
    newEntry.id,
    params.source === 'walk_in' ? 'walk_in_created' : 'token_booked',
    actor,
    params.actorId ?? null,
    { token_number: nextToken, source: params.source, is_priority: isPriority },
    nowIso
  );

  return {
    ok: true,
    status: 'created',
    entry: newEntry,
    state: {
      ...state,
      entries: [...state.entries, newEntry],
      events: nextEvents,
      daily_counters: {
        ...state.daily_counters,
        [counterKey]: nextToken,
      },
    },
  };
}

export function callNextInState(
  state: DemoState,
  params: { actor?: ActorType; actorId?: string | null } = {},
  now: Date = new Date()
):
  | {
      ok: true;
      completedEntry: QueueEntry | null;
      calledEntry: QueueEntry | null;
      snapshot: UndoSnapshot;
      state: DemoState;
    }
  | { ok: false; code: 'QUEUE_PAUSED' | 'NOTHING_TO_CALL'; message: string } {
  const todayDate = getKolkataDateString(now);
  const nowIso = now.toISOString();
  const actor = params.actor ?? 'reception';
  const actorId = params.actorId ?? null;

  const current = getActiveInConsultation(state.entries, todayDate);
  const waiting = sortWaitingEntries(state.entries, todayDate);
  const nextWaiting = waiting[0] ?? null;

  if (nextWaiting && state.settings.queue_paused) {
    return {
      ok: false,
      code: 'QUEUE_PAUSED',
      message: 'Consultation is paused by the doctor.',
    };
  }

  if (!current && !nextWaiting) {
    return {
      ok: false,
      code: 'NOTHING_TO_CALL',
      message: 'No patients waiting in the queue.',
    };
  }

  const previousEntries: QueueEntry[] = [];
  if (current) previousEntries.push({ ...current });
  if (nextWaiting) previousEntries.push({ ...nextWaiting });

  let completedEntry: QueueEntry | null = null;
  let calledEntry: QueueEntry | null = null;

  const nextEntries = state.entries.map((entry) => {
    if (current && entry.id === current.id) {
      completedEntry = {
        ...entry,
        status: 'completed',
        consultation_ended_at: nowIso,
        updated_at: nowIso,
      };
      return completedEntry;
    }
    if (nextWaiting && entry.id === nextWaiting.id) {
      calledEntry = {
        ...entry,
        status: 'in_consultation',
        consultation_started_at: nowIso,
        updated_at: nowIso,
      };
      return calledEntry;
    }
    return entry;
  });

  let nextEvents = state.events;
  if (completedEntry) {
    nextEvents = appendEvent(
      nextEvents,
      state.clinic.id,
      current!.id,
      'consultation_completed',
      actor,
      actorId,
      { token_number: current!.token_number },
      nowIso
    );
  }
  if (calledEntry) {
    nextEvents = appendEvent(
      nextEvents,
      state.clinic.id,
      nextWaiting!.id,
      'consultation_started',
      actor,
      actorId,
      { token_number: nextWaiting!.token_number },
      nowIso
    );
  }

  const actionLabel =
    completedEntry && calledEntry
      ? `Completed #${current!.token_number} & called #${nextWaiting!.token_number}`
      : calledEntry
        ? `Called Token #${nextWaiting!.token_number}`
        : `Marked Token #${current!.token_number} done`;

  return {
    ok: true,
    completedEntry,
    calledEntry,
    snapshot: {
      id: generateId(),
      action_label: actionLabel,
      previous_entries: previousEntries,
      created_at: nowIso,
    },
    state: {
      ...state,
      entries: nextEntries,
      events: nextEvents,
    },
  };
}

export type EntryAction = 'skip' | 'no_show' | 'requeue' | 'priority' | 'unpriority' | 'cancel';

export function transitionEntryInState(
  state: DemoState,
  params: {
    entryId: string;
    action: EntryAction;
    actor: ActorType;
    actorId?: string | null;
  },
  now: Date = new Date()
):
  | { ok: true; entry: QueueEntry; snapshot: UndoSnapshot | null; state: DemoState }
  | { ok: false; code: 'NOT_FOUND' | 'INVALID_TRANSITION'; message: string } {
  const nowIso = now.toISOString();
  const target = state.entries.find((e) => e.id === params.entryId);
  if (!target) {
    return { ok: false, code: 'NOT_FOUND', message: 'Token entry not found.' };
  }

  const previousSnapshot: UndoSnapshot = {
    id: generateId(),
    action_label: '',
    previous_entries: [{ ...target }],
    created_at: nowIso,
  };

  let updated: QueueEntry | null = null;
  let actionLabel = '';

  switch (params.action) {
    case 'skip': {
      if (target.status !== 'waiting' && target.status !== 'in_consultation') {
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: 'Only waiting or in-consultation patients can be skipped.',
        };
      }
      updated = {
        ...target,
        status: 'skipped',
        is_priority: false,
        priority_at: null,
        updated_at: nowIso,
      };
      actionLabel = `Skipped Token #${target.token_number}`;
      break;
    }
    case 'no_show': {
      if (target.status !== 'waiting' && target.status !== 'in_consultation') {
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: 'Only active patients can be marked no-show.',
        };
      }
      updated = {
        ...target,
        status: 'no_show',
        is_priority: false,
        priority_at: null,
        updated_at: nowIso,
      };
      actionLabel = `Marked Token #${target.token_number} as No-show`;
      break;
    }
    case 'cancel': {
      if (target.status !== 'waiting') {
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: 'Only waiting tokens can be cancelled.',
        };
      }
      updated = {
        ...target,
        status: 'cancelled',
        is_priority: false,
        priority_at: null,
        updated_at: nowIso,
      };
      actionLabel = `Cancelled Token #${target.token_number}`;
      break;
    }
    case 'requeue': {
      if (target.status !== 'skipped') {
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: 'Only skipped tokens can be re-queued.',
        };
      }
      updated = {
        ...target,
        status: 'waiting',
        is_priority: false,
        priority_at: null,
        // Setting queued_at to now puts the re-queued patient at the end of the normal group.
        queued_at: nowIso,
        updated_at: nowIso,
      };
      actionLabel = `Re-queued Token #${target.token_number}`;
      break;
    }
    case 'priority': {
      if (target.status !== 'waiting') {
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: 'Priority can only be toggled for waiting patients.',
        };
      }
      updated = {
        ...target,
        is_priority: true,
        priority_at: target.priority_at ?? nowIso,
        updated_at: nowIso,
      };
      actionLabel = `Marked Token #${target.token_number} Priority`;
      break;
    }
    case 'unpriority': {
      if (target.status !== 'waiting') {
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: 'Priority can only be removed for waiting patients.',
        };
      }
      updated = {
        ...target,
        is_priority: false,
        priority_at: null,
        updated_at: nowIso,
      };
      actionLabel = `Removed priority from Token #${target.token_number}`;
      break;
    }
  }

  previousSnapshot.action_label = actionLabel;

  const nextEntries = state.entries.map((e) => (e.id === target.id ? updated! : e));
  const nextEvents = appendEvent(
    state.events,
    state.clinic.id,
    target.id,
    `status_${params.action}`,
    params.actor,
    params.actorId ?? null,
    {
      token_number: target.token_number,
      from_status: target.status,
      to_status: updated.status,
    },
    nowIso
  );

  return {
    ok: true,
    entry: updated,
    snapshot: params.action === 'cancel' ? null : previousSnapshot,
    state: {
      ...state,
      entries: nextEntries,
      events: nextEvents,
    },
  };
}

export function undoActionInState(
  state: DemoState,
  snapshot: UndoSnapshot,
  params: { actor?: ActorType; actorId?: string | null } = {},
  now: Date = new Date()
):
  | { ok: true; state: DemoState }
  | { ok: false; code: 'CONFLICT_IN_CONSULTATION' | 'INVALID_SNAPSHOT'; message: string } {
  if (!snapshot.previous_entries || snapshot.previous_entries.length === 0) {
    return { ok: false, code: 'INVALID_SNAPSHOT', message: 'Nothing to undo.' };
  }

  const nowIso = now.toISOString();
  const prevById = new Map(snapshot.previous_entries.map((e) => [e.id, e]));

  const nextEntries = state.entries.map((entry) => {
    const prev = prevById.get(entry.id);
    if (!prev) return entry;
    return {
      ...entry,
      status: prev.status,
      is_priority: prev.is_priority,
      priority_at: prev.priority_at,
      queued_at: prev.queued_at,
      consultation_started_at: prev.consultation_started_at,
      consultation_ended_at: prev.consultation_ended_at,
      updated_at: nowIso,
    };
  });

  // Ensure undo never violates the single in_consultation invariant.
  const datesInSnapshot = new Set(snapshot.previous_entries.map((e) => e.clinic_date));
  for (const dateKey of datesInSnapshot) {
    const inConsultCount = nextEntries.filter(
      (e) => e.clinic_date === dateKey && e.status === 'in_consultation'
    ).length;
    if (inConsultCount > 1) {
      return {
        ok: false,
        code: 'CONFLICT_IN_CONSULTATION',
        message: 'Cannot undo because another patient is already in consultation.',
      };
    }
  }

  const nextEvents = appendEvent(
    state.events,
    state.clinic.id,
    snapshot.previous_entries[0]?.id ?? null,
    'undo',
    params.actor ?? 'reception',
    params.actorId ?? null,
    {
      action_label: snapshot.action_label,
      restored_ids: snapshot.previous_entries.map((e) => e.id),
    },
    nowIso
  );

  return {
    ok: true,
    state: {
      ...state,
      entries: nextEntries,
      events: nextEvents,
    },
  };
}

export function recordMobileRevealInState(
  state: DemoState,
  params: {
    entryId: string;
    actorRole: StaffRole;
    actorId?: string | null;
  },
  now: Date = new Date()
):
  | { ok: true; mobile: string | null; state: DemoState }
  | { ok: false; code: 'FORBIDDEN' | 'NOT_FOUND'; message: string } {
  if (params.actorRole !== 'reception' && params.actorRole !== 'admin') {
    return {
      ok: false,
      code: 'FORBIDDEN',
      message: 'Only reception or admin staff can reveal patient mobile numbers.',
    };
  }

  const target = state.entries.find((e) => e.id === params.entryId);
  if (!target) {
    return { ok: false, code: 'NOT_FOUND', message: 'Token entry not found.' };
  }

  const nowIso = now.toISOString();
  const nextEvents = appendEvent(
    state.events,
    state.clinic.id,
    target.id,
    'mobile_revealed',
    'reception',
    params.actorId ?? null,
    { token_number: target.token_number, staff_role: params.actorRole },
    nowIso
  );

  return {
    ok: true,
    mobile: target.mobile,
    state: {
      ...state,
      events: nextEvents,
    },
  };
}

export function updateSettingsInState(
  state: DemoState,
  patch: {
    bookings_open?: boolean;
    queue_paused?: boolean;
    session_override?: SessionOverride;
    break_duration_minutes?: number | null;
    delay_notice?: string;
    avg_consult_minutes?: number;
    actor?: ActorType;
    actorId?: string | null;
  },
  now: Date = new Date()
): DemoState {
  const nowIso = now.toISOString();
  const nextSettings: ClinicSettings = {
    ...state.settings,
    bookings_open: patch.bookings_open ?? state.settings.bookings_open,
    queue_paused: patch.queue_paused ?? state.settings.queue_paused,
    session_override: patch.session_override ?? state.settings.session_override ?? 'auto',
    break_duration_minutes:
      patch.break_duration_minutes !== undefined
        ? patch.break_duration_minutes === null
          ? null
          : clamp(Math.round(patch.break_duration_minutes), 5, 120)
        : state.settings.break_duration_minutes ?? null,
    delay_notice:
      patch.delay_notice !== undefined
        ? patch.delay_notice.trim().slice(0, 120)
        : state.settings.delay_notice,
    avg_consult_minutes:
      patch.avg_consult_minutes !== undefined
        ? clamp(Math.round(patch.avg_consult_minutes), 3, 30)
        : state.settings.avg_consult_minutes,
    updated_at: nowIso,
    updated_by: patch.actorId ?? null,
  };

  const nextEvents = appendEvent(
    state.events,
    state.clinic.id,
    null,
    'settings_updated',
    patch.actor ?? 'doctor',
    patch.actorId ?? null,
    {
      bookings_open: nextSettings.bookings_open,
      queue_paused: nextSettings.queue_paused,
      session_override: nextSettings.session_override,
      break_duration_minutes: nextSettings.break_duration_minutes,
      avg_consult_minutes: nextSettings.avg_consult_minutes,
      has_delay_notice: nextSettings.delay_notice.length > 0,
    },
    nowIso
  );

  return {
    ...state,
    settings: nextSettings,
    events: nextEvents,
  };
}

export function updateClinicProfileInState(
  state: DemoState,
  patch: Partial<
    Pick<
      Clinic,
      | 'name'
      | 'doctor_name'
      | 'speciality'
      | 'area'
      | 'timings'
      | 'full_address'
      | 'maps_url'
      | 'clinic_phone'
      | 'clinic_whatsapp'
      | 'doctor_credentials'
      | 'consultation_fee_note'
      | 'emergency_disclaimer'
    >
  >,
  actorId: string | null = null,
  now: Date = new Date()
): DemoState {
  const nowIso = now.toISOString();
  const nextClinic: Clinic = {
    ...state.clinic,
    ...patch,
    clinic_whatsapp:
      patch.clinic_whatsapp !== undefined
        ? patch.clinic_whatsapp.trim()
        : state.clinic.clinic_whatsapp,
    clinic_phone:
      patch.clinic_phone !== undefined ? patch.clinic_phone.trim() : state.clinic.clinic_phone,
    maps_url: patch.maps_url !== undefined ? patch.maps_url.trim() : state.clinic.maps_url,
    full_address:
      patch.full_address !== undefined ? patch.full_address.trim() : state.clinic.full_address,
  };

  const nextEvents = appendEvent(
    state.events,
    state.clinic.id,
    null,
    'clinic_profile_updated',
    'doctor',
    actorId,
    { updated_fields: Object.keys(patch) },
    nowIso
  );

  return {
    ...state,
    clinic: nextClinic,
    events: nextEvents,
  };
}

export function buildPublicClinicSummary(
  clinic: Clinic,
  settings: ClinicSettings,
  entries: QueueEntry[],
  now: Date = new Date()
): PublicClinicSummary {
  const todayDate = getKolkataDateString(now);
  const current = getActiveInConsultation(entries, todayDate);
  const waiting = sortWaitingEntries(entries, todayDate);
  const activeCount = waiting.length + (current ? 1 : 0);
  const effectiveAvg = computeEffectiveAvgMinutes(
    entries,
    todayDate,
    settings.avg_consult_minutes
  );

  return {
    clinic,
    settings,
    clinic_status: deriveClinicStatus(settings, activeCount, now),
    session_info: getClinicSessionInfo(now),
    today_date: todayDate,
    current_token: current?.token_number ?? null,
    waiting_count: waiting.length,
    effective_avg_minutes: effectiveAvg.minutes,
    next_wait_range: computeWaitRange(activeCount, effectiveAvg.minutes),
    expected_finish_at:
      activeCount > 0
        ? computeExpectedFinish(entries, todayDate, effectiveAvg.minutes, now).toISOString()
        : null,
  };
}

export function buildTrackingView(
  clinic: Clinic,
  settings: ClinicSettings,
  entries: QueueEntry[],
  trackingId: string,
  now: Date = new Date()
): TrackingView | null {
  const entry = entries.find((e) => e.id === trackingId);
  if (!entry) return null;

  const todayDate = getKolkataDateString(now);
  const isPreviousDay = entry.clinic_date !== todayDate;
  const current = getActiveInConsultation(entries, todayDate);
  const waiting = sortWaitingEntries(entries, todayDate);
  const activeCount = waiting.length + (current ? 1 : 0);
  const effectiveAvg = computeEffectiveAvgMinutes(
    entries,
    todayDate,
    settings.avg_consult_minutes
  );
  const patientsAhead = isPreviousDay ? null : getPatientsAhead(entries, entry.id, todayDate);

  let waitRange: WaitRange | null = null;
  let estimatedTurnAt: string | null = null;
  let arrivalGuidance: ArrivalGuidance | null = null;

  if (!isPreviousDay && patientsAhead !== null && !settings.queue_paused) {
    waitRange = computeWaitRange(patientsAhead, effectiveAvg.minutes);
    const turnDate = addMinutes(now, waitRange.estimate);
    estimatedTurnAt = turnDate.toISOString();
    arrivalGuidance = computeArrivalGuidance(turnDate, now);
  }

  return {
    entry: {
      id: entry.id,
      clinic_id: entry.clinic_id,
      clinic_date: entry.clinic_date,
      token_number: entry.token_number,
      first_name: getFirstName(entry.patient_name),
      visit_type: entry.visit_type,
      source: entry.source,
      status: entry.status,
      is_priority: entry.is_priority,
      whatsapp_opt_in: entry.whatsapp_opt_in ?? false,
      booked_at: entry.booked_at,
      consultation_started_at: entry.consultation_started_at,
      consultation_ended_at: entry.consultation_ended_at,
    },
    clinic,
    settings,
    clinic_status: deriveClinicStatus(settings, activeCount, now),
    session_info: getClinicSessionInfo(now),
    today_date: todayDate,
    is_previous_day: isPreviousDay,
    current_token: current?.token_number ?? null,
    waiting_count: waiting.length,
    patients_ahead: patientsAhead,
    effective_avg_minutes: effectiveAvg.minutes,
    wait_range: waitRange,
    estimated_turn_at: estimatedTurnAt,
    arrival_guidance: arrivalGuidance,
  };
}

export function buildDoctorSummary(
  settings: ClinicSettings,
  entries: QueueEntry[],
  now: Date = new Date()
): DoctorSummary {
  const todayDate = getKolkataDateString(now);
  const todayEntries = getTodayEntries(entries, todayDate);
  const current = getActiveInConsultation(entries, todayDate);
  const waitingCount = todayEntries.filter((e) => e.status === 'waiting').length;
  const completedCount = todayEntries.filter((e) => e.status === 'completed').length;
  const skippedCount = todayEntries.filter((e) => e.status === 'skipped').length;
  const noShowCount = todayEntries.filter((e) => e.status === 'no_show').length;
  const cancelledCount = todayEntries.filter((e) => e.status === 'cancelled').length;
  const whatsappOptInCount = todayEntries.filter((e) => e.whatsapp_opt_in).length;

  const effectiveAvg = computeEffectiveAvgMinutes(
    entries,
    todayDate,
    settings.avg_consult_minutes
  );
  const activeCount = waitingCount + (current ? 1 : 0);

  return {
    waiting_count: waitingCount,
    in_consultation_token: current?.token_number ?? null,
    completed_count: completedCount,
    skipped_count: skippedCount,
    no_show_count: noShowCount,
    cancelled_count: cancelledCount,
    whatsapp_opt_in_count: whatsappOptInCount,
    expected_finish_at:
      activeCount > 0
        ? computeExpectedFinish(entries, todayDate, effectiveAvg.minutes, now).toISOString()
        : null,
    excludes_pause_duration: settings.queue_paused,
    effective_avg: effectiveAvg,
  };
}

export function isTerminalOrSkipped(status: EntryStatus): boolean {
  return status === 'completed' || status === 'skipped' || status === 'no_show' || status === 'cancelled';
}
