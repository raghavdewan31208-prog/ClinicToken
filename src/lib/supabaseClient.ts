import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Clinic,
  ClinicSettings,
  PublicClinicSummary,
  QueueEntry,
  QueueSource,
  StaffProfile,
  TrackingView,
  UndoSnapshot,
  VisitType,
} from '../types';
import {
  computeArrivalGuidance,
  computeWaitRange,
  deriveClinicStatus,
  normalizePatientName,
} from './queueLogic';
import { addMinutes, getClinicSessionInfo, getKolkataDateString } from './timeUtils';
import type { EntryAction } from './queueLogic';
import type { SessionOverride } from '../types';

export const DEFAULT_CLINIC_ID = '11111111-1111-4111-8111-111111111111';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getConfiguredClinicId(): string {
  return (import.meta.env.VITE_CLINIC_ID ?? '').trim() || DEFAULT_CLINIC_ID;
}

export function getConfiguredClinicWhatsApp(): string {
  return (import.meta.env.VITE_CLINIC_WHATSAPP ?? '').trim();
}

export function getConfiguredPublicAppUrl(): string {
  return (import.meta.env.VITE_PUBLIC_APP_URL ?? '').trim();
}

let cachedClient: SupabaseClient | null = null;

async function getClient(): Promise<SupabaseClient> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured in environment variables.');
  }
  if (!cachedClient) {
    const { createClient } = await import('@supabase/supabase-js');
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Maps Postgres/Supabase technical error messages to calm, user-friendly text
 * while keeping raw error details strictly in the browser console.
 */
export function mapSupabaseError(error: unknown, fallback = 'Unable to reach clinic service.'): string {
  console.error('[NoWait Supabase Error]', error);
  const raw =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error ?? '');

  if (raw.includes('OUTSIDE_SESSION')) {
    return 'Clinic is currently outside session hours (10:00 AM–1:00 PM & 6:00–9:00 PM IST).';
  }
  if (raw.includes('CLINIC_CLOSED')) {
    return 'Clinic is currently closed.';
  }
  if (raw.includes('BOOKINGS_PAUSED')) {
    return 'New online bookings are currently paused.';
  }
  if (raw.includes('QUEUE_PAUSED')) {
    return 'Consultation is currently paused by the doctor.';
  }
  if (raw.includes('NOTHING_TO_CALL')) {
    return 'No patients are waiting in the queue.';
  }
  if (raw.includes('UNAUTHORIZED')) {
    return 'Staff login is required for this action.';
  }
  if (raw.includes('FORBIDDEN')) {
    return 'Your staff role does not have permission for this setting.';
  }
  if (raw.includes('INVALID_TRANSITION')) {
    return 'This token status has already changed. Please refresh.';
  }
  if (raw.includes('INVALID_INPUT')) {
    return 'Please check the entered patient details and try again.';
  }
  if (raw.includes('Invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (raw.toLowerCase().includes('failed to fetch') || raw.toLowerCase().includes('network')) {
    return 'Network error: could not connect to Supabase. Please retry.';
  }
  return fallback;
}

interface RpcPublicClinicResponse {
  clinic: Clinic;
  settings: ClinicSettings;
  today_date: string;
  current_token: number | null;
  waiting_count: number;
  effective_avg_minutes: number;
}

export async function fetchPublicClinicSummaryRpc(
  clinicId: string,
  now: Date = new Date()
): Promise<PublicClinicSummary> {
  const client = await getClient();
  const { data, error } = await client.rpc('get_public_clinic_state', {
    p_clinic_id: clinicId,
  });

  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not load clinic queue.'));
  }

  const payload = data as RpcPublicClinicResponse;
  const activeCount = payload.waiting_count + (payload.current_token !== null ? 1 : 0);
  const effectiveAvg = payload.effective_avg_minutes || payload.settings.avg_consult_minutes || 8;

  return {
    clinic: payload.clinic,
    settings: payload.settings,
    clinic_status: deriveClinicStatus(payload.settings, activeCount, now),
    session_info: getClinicSessionInfo(now),
    today_date: payload.today_date,
    current_token: payload.current_token,
    waiting_count: payload.waiting_count,
    effective_avg_minutes: effectiveAvg,
    next_wait_range: computeWaitRange(activeCount, effectiveAvg),
    expected_finish_at:
      activeCount > 0 ? addMinutes(now, activeCount * effectiveAvg).toISOString() : null,
  };
}

export async function createTokenRpc(params: {
  clinicId: string;
  patientName: string;
  mobile: string | null;
  visitType: VisitType;
  source: QueueSource;
  isPriority?: boolean;
  whatsappOptIn?: boolean;
}): Promise<{ status: 'created' | 'duplicate'; entry_id: string; token_number: number }> {
  const client = await getClient();
  const { data, error } = await client.rpc('create_token', {
    p_clinic_id: params.clinicId,
    p_patient_name: normalizePatientName(params.patientName),
    p_mobile: params.mobile,
    p_visit_type: params.visitType,
    p_source: params.source,
    p_is_priority: Boolean(params.isPriority),
    p_whatsapp_opt_in: Boolean(params.whatsappOptIn),
  });

  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not create token.'));
  }

  const res = data as {
    status: 'created' | 'duplicate';
    entry_id: string;
    token_number: number;
  };
  return res;
}

interface RpcTrackingResponse {
  entry: TrackingView['entry'];
  clinic: Clinic;
  settings: ClinicSettings;
  today_date: string;
  is_previous_day: boolean;
  current_token: number | null;
  waiting_count: number;
  patients_ahead: number | null;
  effective_avg_minutes: number;
}

export async function fetchTrackingViewRpc(
  entryId: string,
  now: Date = new Date()
): Promise<TrackingView | null> {
  const client = await getClient();
  const { data, error } = await client.rpc('get_tracking', {
    p_entry_id: entryId,
  });

  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not load tracking status.'));
  }

  if (!data) return null;

  const payload = data as RpcTrackingResponse;
  const activeCount = payload.waiting_count + (payload.current_token !== null ? 1 : 0);
  const avg = payload.effective_avg_minutes || payload.settings.avg_consult_minutes || 8;

  let waitRange = null;
  let estimatedTurnAt: string | null = null;
  let arrivalGuidance = null;

  if (!payload.is_previous_day && payload.patients_ahead !== null && !payload.settings.queue_paused) {
    waitRange = computeWaitRange(payload.patients_ahead, avg);
    const turnDate = addMinutes(now, waitRange.estimate);
    estimatedTurnAt = turnDate.toISOString();
    arrivalGuidance = computeArrivalGuidance(turnDate, now);
  }

  return {
    entry: payload.entry,
    clinic: payload.clinic,
    settings: payload.settings,
    clinic_status: deriveClinicStatus(payload.settings, activeCount, now),
    session_info: getClinicSessionInfo(now),
    today_date: payload.today_date,
    is_previous_day: payload.is_previous_day,
    current_token: payload.current_token,
    waiting_count: payload.waiting_count,
    patients_ahead: payload.patients_ahead,
    effective_avg_minutes: avg,
    wait_range: waitRange,
    estimated_turn_at: estimatedTurnAt,
    arrival_guidance: arrivalGuidance,
  };
}

export async function fetchStaffQueueState(clinicId: string): Promise<{
  clinic: Clinic;
  settings: ClinicSettings;
  entries: QueueEntry[];
}> {
  const client = await getClient();
  const today = getKolkataDateString();

  const [clinicRes, settingsRes, entriesRes] = await Promise.all([
    client.from('clinics').select('*').eq('id', clinicId).single(),
    client.from('clinic_settings').select('*').eq('clinic_id', clinicId).single(),
    client
      .from('queue_entries')
      .select('*')
      .eq('clinic_id', clinicId)
      .eq('clinic_date', today)
      .order('token_number', { ascending: true }),
  ]);

  if (clinicRes.error) throw new Error(mapSupabaseError(clinicRes.error));
  if (settingsRes.error) throw new Error(mapSupabaseError(settingsRes.error));
  if (entriesRes.error) throw new Error(mapSupabaseError(entriesRes.error));

  return {
    clinic: clinicRes.data as Clinic,
    settings: settingsRes.data as ClinicSettings,
    entries: (entriesRes.data ?? []) as QueueEntry[],
  };
}

export async function callNextRpc(clinicId: string): Promise<UndoSnapshot> {
  const client = await getClient();
  const { data, error } = await client.rpc('call_next', { p_clinic_id: clinicId });
  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not call next patient.'));
  }

  const res = data as {
    completed_id: string | null;
    called_id: string | null;
    previous_entries: QueueEntry[];
  };

  return {
    id: crypto.randomUUID(),
    action_label: 'Queue updated',
    previous_entries: res.previous_entries ?? [],
    created_at: new Date().toISOString(),
  };
}

export async function updateEntryStatusRpc(
  entryId: string,
  action: EntryAction
): Promise<UndoSnapshot> {
  const client = await getClient();
  const { data, error } = await client.rpc('update_entry_status', {
    p_entry_id: entryId,
    p_action: action,
  });

  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not update token status.'));
  }

  const res = data as {
    entry_id: string;
    status: string;
    previous_entries: QueueEntry[];
  };

  return {
    id: crypto.randomUUID(),
    action_label: `Updated status (${action})`,
    previous_entries: res.previous_entries ?? [],
    created_at: new Date().toISOString(),
  };
}

export async function undoQueueActionRpc(
  clinicId: string,
  snapshot: UndoSnapshot
): Promise<void> {
  const client = await getClient();
  const { error } = await client.rpc('undo_queue_action', {
    p_clinic_id: clinicId,
    p_snapshot: snapshot.previous_entries,
  });
  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not undo the previous action.'));
  }
}

export async function logMobileRevealRpc(entryId: string): Promise<string | null> {
  const client = await getClient();
  const { data, error } = await client.rpc('log_mobile_reveal', {
    p_entry_id: entryId,
  });
  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not reveal patient mobile number.'));
  }
  return ((data as { mobile: string | null } | null)?.mobile) ?? null;
}

export async function updateClinicSettingsRpc(
  clinicId: string,
  patch: {
    bookings_open?: boolean;
    queue_paused?: boolean;
    session_override?: SessionOverride;
    break_duration_minutes?: number | null;
    delay_notice?: string;
    avg_consult_minutes?: number;
  }
): Promise<ClinicSettings> {
  const client = await getClient();
  const clearNotice = patch.delay_notice !== undefined && patch.delay_notice.trim() === '';
  const clearBreak = patch.break_duration_minutes === null;
  const { data, error } = await client.rpc('update_clinic_settings', {
    p_clinic_id: clinicId,
    p_bookings_open: patch.bookings_open ?? null,
    p_queue_paused: patch.queue_paused ?? null,
    p_delay_notice: patch.delay_notice !== undefined && !clearNotice ? patch.delay_notice : null,
    p_clear_delay_notice: clearNotice,
    p_avg_consult_minutes: patch.avg_consult_minutes ?? null,
    p_session_override: patch.session_override ?? null,
    p_break_duration_minutes:
      patch.break_duration_minutes !== undefined && patch.break_duration_minutes !== null
        ? patch.break_duration_minutes
        : null,
    p_clear_break_duration: clearBreak,
  });

  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not save clinic settings.'));
  }

  return data as ClinicSettings;
}

export async function updateClinicProfileRpc(
  clinicId: string,
  patch: Partial<
    Pick<
      Clinic,
      | 'full_address'
      | 'maps_url'
      | 'clinic_phone'
      | 'clinic_whatsapp'
      | 'doctor_credentials'
      | 'consultation_fee_note'
      | 'emergency_disclaimer'
    >
  >
): Promise<Clinic> {
  const client = await getClient();
  const { data, error } = await client.rpc('update_clinic_profile', {
    p_clinic_id: clinicId,
    p_full_address: patch.full_address ?? null,
    p_maps_url: patch.maps_url ?? null,
    p_clinic_phone: patch.clinic_phone ?? null,
    p_clinic_whatsapp: patch.clinic_whatsapp ?? null,
    p_doctor_credentials: patch.doctor_credentials ?? null,
    p_consultation_fee_note: patch.consultation_fee_note ?? null,
    p_emergency_disclaimer: patch.emergency_disclaimer ?? null,
  });

  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not update clinic contact settings.'));
  }

  return data as Clinic;
}

export async function getAuthSessionAndProfile(clinicId: string): Promise<{
  user: { id: string; email: string | null } | null;
  profile: StaffProfile | null;
}> {
  const client = await getClient();
  const { data: sessionData, error: sessionErr } = await client.auth.getSession();
  if (sessionErr) {
    throw new Error(mapSupabaseError(sessionErr, 'Failed to read session.'));
  }

  const user = sessionData.session?.user ?? null;
  if (!user) {
    return { user: null, profile: null };
  }

  const { data: profile, error: profErr } = await client
    .from('profiles')
    .select('id, clinic_id, role, display_name')
    .eq('id', user.id)
    .eq('clinic_id', clinicId)
    .maybeSingle();

  if (profErr) {
    throw new Error(mapSupabaseError(profErr, 'Could not verify staff profile.'));
  }

  return {
    user: { id: user.id, email: user.email ?? null },
    profile: (profile as StaffProfile | null) ?? null,
  };
}

export async function signInStaffWithPassword(
  email: string,
  password: string,
  clinicId: string
): Promise<{ user: { id: string; email: string | null }; profile: StaffProfile | null }> {
  const client = await getClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    throw new Error(mapSupabaseError(error, 'Sign in failed.'));
  }

  const { data: profile, error: profErr } = await client
    .from('profiles')
    .select('id, clinic_id, role, display_name')
    .eq('id', data.user.id)
    .eq('clinic_id', clinicId)
    .maybeSingle();

  if (profErr) {
    throw new Error(mapSupabaseError(profErr, 'Could not load staff profile.'));
  }

  return {
    user: { id: data.user.id, email: data.user.email ?? null },
    profile: (profile as StaffProfile | null) ?? null,
  };
}

export async function signOutStaffSession(): Promise<void> {
  const client = await getClient();
  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(mapSupabaseError(error, 'Could not sign out.'));
  }
}

export function subscribeStaffAuthChanges(
  callback: (event: string, hasSession: boolean) => void
): () => void {
  let active = true;
  let unsub: (() => void) | null = null;
  void getClient().then((client) => {
    if (!active) return;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      callback(event, Boolean(session));
    });
    unsub = () => data.subscription.unsubscribe();
  });
  return () => {
    active = false;
    unsub?.();
  };
}

export function subscribeStaffRealtime(clinicId: string, onChange: () => void): () => void {
  let active = true;
  let cleanup: (() => void) | null = null;
  void getClient().then((client) => {
    if (!active) return;
    const channel = client
      .channel(`staff-clinic-${clinicId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue_entries',
          filter: `clinic_id=eq.${clinicId}`,
        },
        onChange
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'clinic_settings',
          filter: `clinic_id=eq.${clinicId}`,
        },
        onChange
      )
      .subscribe();
    cleanup = () => {
      void client.removeChannel(channel);
    };
  });

  return () => {
    active = false;
    cleanup?.();
  };
}

/**
 * Privacy-safe public broadcast: sends ONLY clinic_id, current_token, waiting_count,
 * and timestamp via REST httpSend — NEVER patient names or mobile numbers. Patient
 * tracking pages react by refetching their own safe view via `get_tracking` RPC.
 */
export async function emitPublicQueuePing(
  clinicId: string,
  currentToken: number | null,
  waitingCount: number
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const client = await getClient();
    const channel = client.channel(`clinic-public:${clinicId}`);
    await channel.httpSend('queue_ping', {
      clinic_id: clinicId,
      current_token: currentToken,
      waiting_count: waitingCount,
      version: Date.now(),
    });
    await client.removeChannel(channel);
  } catch {
    // Non-fatal: 10-second RPC polling fallback covers missed broadcasts
  }
}

export function subscribePublicQueuePing(
  clinicId: string,
  onPing: () => void,
  onStatusChange?: (status: 'connected' | 'reconnecting' | 'stale') => void
): () => void {
  let active = true;
  let cleanup: (() => void) | null = null;
  void getClient().then((client) => {
    if (!active) return;
    const channel = client
      .channel(`clinic-public:${clinicId}`)
      .on('broadcast', { event: 'queue_ping' }, onPing)
      .subscribe((status) => {
        if (!onStatusChange) return;
        if (status === 'SUBSCRIBED') onStatusChange('connected');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          onStatusChange('stale');
        } else {
          onStatusChange('reconnecting');
        }
      });
    cleanup = () => {
      void client.removeChannel(channel);
    };
  });

  return () => {
    active = false;
    cleanup?.();
  };
}
