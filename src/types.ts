export type VisitType = 'first_visit' | 'follow_up' | 'report_review' | 'other';

export type QueueSource = 'online' | 'walk_in';

export type EntryStatus =
  | 'waiting'
  | 'in_consultation'
  | 'completed'
  | 'skipped'
  | 'no_show'
  | 'cancelled';

export type StaffRole = 'reception' | 'doctor' | 'admin';

export type ClinicStatus = 'open' | 'bookings_paused' | 'queue_paused' | 'closed';

export type SessionOverride = 'auto' | 'force_open' | 'force_closed';

export type SessionPhase =
  | 'before_morning'
  | 'morning'
  | 'lunch_gap'
  | 'evening'
  | 'after_closing';

export interface ClinicSessionInfo {
  in_session: boolean;
  current_session: 'morning' | 'evening' | null;
  phase: SessionPhase;
  next_session_label_en: string;
  next_session_label_hi: string;
}

export type Language = 'en' | 'hi';

export type AppMode = 'demo' | 'supabase';

export type ActorType = 'patient' | 'reception' | 'doctor' | 'system';

export interface Clinic {
  id: string;
  name: string;
  doctor_name: string;
  speciality: string;
  area: string;
  timings: string;
  full_address: string;
  maps_url: string;
  clinic_phone: string;
  clinic_whatsapp: string;
  doctor_credentials: string;
  consultation_fee_note: string;
  emergency_disclaimer: string;
  created_at: string;
}

export interface ClinicSettings {
  clinic_id: string;
  bookings_open: boolean;
  queue_paused: boolean;
  session_override: SessionOverride;
  break_duration_minutes: number | null;
  delay_notice: string;
  avg_consult_minutes: number;
  updated_at: string;
  updated_by: string | null;
}

export interface QueueEntry {
  id: string;
  clinic_id: string;
  clinic_date: string;
  token_number: number;
  patient_name: string;
  mobile: string | null;
  visit_type: VisitType;
  source: QueueSource;
  status: EntryStatus;
  is_priority: boolean;
  priority_at: string | null;
  whatsapp_opt_in: boolean;
  queued_at: string;
  booked_at: string;
  consultation_started_at: string | null;
  consultation_ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SafeTrackingEntry {
  id: string;
  clinic_id: string;
  clinic_date: string;
  token_number: number;
  first_name: string;
  visit_type: VisitType;
  source: QueueSource;
  status: EntryStatus;
  is_priority: boolean;
  whatsapp_opt_in: boolean;
  booked_at: string;
  consultation_started_at: string | null;
  consultation_ended_at: string | null;
}

export interface QueueEvent {
  id: string;
  clinic_id: string;
  entry_id: string | null;
  event_type: string;
  actor: ActorType;
  actor_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface EffectiveAvgResult {
  minutes: number;
  basis: 'rolling' | 'doctor_default';
  sample_count: number;
}

export interface WaitRange {
  low: number;
  high: number;
  estimate: number;
  is_next: boolean;
}

export interface ArrivalGuidance {
  reach_by: string;
  is_close: boolean;
}

export interface PublicClinicSummary {
  clinic: Clinic;
  settings: ClinicSettings;
  clinic_status: ClinicStatus;
  session_info: ClinicSessionInfo;
  today_date: string;
  current_token: number | null;
  waiting_count: number;
  effective_avg_minutes: number;
  next_wait_range: WaitRange;
  expected_finish_at: string | null;
}

export interface TrackingView {
  entry: SafeTrackingEntry;
  clinic: Clinic;
  settings: ClinicSettings;
  clinic_status: ClinicStatus;
  session_info: ClinicSessionInfo;
  today_date: string;
  is_previous_day: boolean;
  current_token: number | null;
  waiting_count: number;
  patients_ahead: number | null;
  effective_avg_minutes: number;
  wait_range: WaitRange | null;
  estimated_turn_at: string | null;
  arrival_guidance: ArrivalGuidance | null;
}

export interface UndoSnapshot {
  id: string;
  action_label: string;
  previous_entries: QueueEntry[];
  created_at: string;
}

export interface DemoState {
  version: 1;
  clinic: Clinic;
  settings: ClinicSettings;
  entries: QueueEntry[];
  events: QueueEvent[];
  daily_counters: Record<string, number>;
}

export interface StaffProfile {
  id: string;
  clinic_id: string;
  role: StaffRole;
  display_name: string;
}

export interface DoctorSummary {
  waiting_count: number;
  in_consultation_token: number | null;
  completed_count: number;
  skipped_count: number;
  no_show_count: number;
  cancelled_count: number;
  whatsapp_opt_in_count: number;
  expected_finish_at: string | null;
  excludes_pause_duration: boolean;
  effective_avg: EffectiveAvgResult;
}
