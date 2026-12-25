-- =============================================================================
-- NoWait Clinic — Supabase Postgres Schema, Row Level Security & RPCs
-- =============================================================================
-- Design principles:
-- 1. Zero direct table access for the `anon` role. Patients only interact with
--    the database through SECURITY DEFINER RPC functions that validate inputs,
--    enforce clinic rules, and return only safe fields.
-- 2. Authenticated staff (reception / doctor / admin) are linked to a clinic
--    via `public.profiles` and can read only rows belonging to their clinic.
-- 3. All state-changing queue operations run inside transactional RPCs so token
--    numbering, duplicate-mobile checks, and the "at most one in consultation"
--    rule are enforced atomically in Postgres, never trusted to the browser.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  doctor_name text not null,
  speciality text not null,
  area text not null,
  timings text not null,
  full_address text not null default '',
  maps_url text not null default '',
  clinic_phone text not null default '',
  clinic_whatsapp text not null default '',
  doctor_credentials text not null default '',
  consultation_fee_note text not null default '',
  emergency_disclaimer text not null default '',
  created_at timestamptz not null default now()
);

alter table public.clinics add column if not exists full_address text not null default '';
alter table public.clinics add column if not exists maps_url text not null default '';
alter table public.clinics add column if not exists clinic_phone text not null default '';
alter table public.clinics add column if not exists clinic_whatsapp text not null default '';
alter table public.clinics add column if not exists doctor_credentials text not null default '';
alter table public.clinics add column if not exists consultation_fee_note text not null default '';
alter table public.clinics add column if not exists emergency_disclaimer text not null default '';

create table if not exists public.clinic_settings (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  bookings_open boolean not null default true,
  queue_paused boolean not null default false,
  session_override text not null default 'auto' check (session_override in ('auto', 'force_open', 'force_closed')),
  break_duration_minutes integer null check (break_duration_minutes is null or break_duration_minutes between 5 and 120),
  delay_notice text not null default '' check (char_length(delay_notice) <= 120),
  avg_consult_minutes integer not null default 8 check (avg_consult_minutes between 3 and 30),
  updated_at timestamptz not null default now(),
  updated_by uuid null references auth.users(id) on delete set null
);

alter table public.clinic_settings add column if not exists session_override text not null default 'auto';
alter table public.clinic_settings add column if not exists break_duration_minutes integer null;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  role text not null check (role in ('reception', 'doctor', 'admin')),
  display_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.queue_entries (
  -- `id` is also the unguessable private patient tracking ID (/track/:id).
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  clinic_date date not null default (timezone('Asia/Kolkata', now()))::date,
  token_number integer not null check (token_number > 0),
  patient_name text not null check (char_length(btrim(patient_name)) between 2 and 60),
  mobile text null check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  visit_type text not null check (visit_type in ('first_visit', 'follow_up', 'report_review', 'other')),
  source text not null check (source in ('online', 'walk_in')),
  status text not null check (status in ('waiting', 'in_consultation', 'completed', 'skipped', 'no_show', 'cancelled')),
  is_priority boolean not null default false,
  priority_at timestamptz null,
  whatsapp_opt_in boolean not null default false,
  -- `queued_at` sets service order within normal waiting patients; re-queued
  -- skipped patients get a fresh `queued_at` so they go to the end of normal.
  queued_at timestamptz not null default now(),
  booked_at timestamptz not null default now(),
  consultation_started_at timestamptz null,
  consultation_ended_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.queue_entries add column if not exists whatsapp_opt_in boolean not null default false;

create table if not exists public.queue_events (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  entry_id uuid null references public.queue_entries(id) on delete set null,
  event_type text not null,
  actor text not null check (actor in ('patient', 'reception', 'doctor', 'system')),
  actor_id uuid null references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_counters (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  clinic_date date not null,
  last_token integer not null default 0 check (last_token >= 0),
  primary key (clinic_id, clinic_date)
);

-- -----------------------------------------------------------------------------
-- 2. CONSTRAINTS & INDEXES
-- -----------------------------------------------------------------------------

-- Sequential token numbers are unique per clinic per Asia/Kolkata day.
create unique index if not exists idx_queue_entries_clinic_date_token
  on public.queue_entries (clinic_id, clinic_date, token_number);

-- Prevent duplicate active tokens for the same mobile on the same day.
-- Walk-ins with NULL mobile and completed/cancelled/no_show/skipped tokens are excluded.
create unique index if not exists idx_queue_entries_active_mobile
  on public.queue_entries (clinic_id, clinic_date, mobile)
  where mobile is not null and status in ('waiting', 'in_consultation');

-- Guarantee at most ONE patient is in_consultation per clinic per day.
create unique index if not exists idx_queue_entries_one_in_consultation
  on public.queue_entries (clinic_id, clinic_date)
  where status = 'in_consultation';

-- Fast lookup for ordered waiting queue and staff dashboard filters.
create index if not exists idx_queue_entries_service_order
  on public.queue_entries (clinic_id, clinic_date, status, is_priority desc, priority_at asc, queued_at asc, token_number asc);

create index if not exists idx_queue_events_clinic_created
  on public.queue_events (clinic_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 3. INTERNAL HELPER FUNCTIONS
-- -----------------------------------------------------------------------------

create or replace function public.kolkata_today()
returns date
language sql
stable
set search_path = public
as $$
  select (timezone('Asia/Kolkata', now()))::date;
$$;

-- Active clinic sessions in IST: 10:00 AM–1:00 PM (600–780) and 6:00–9:00 PM (1080–1260).
create or replace function public.is_kolkata_in_session()
returns boolean
language sql
stable
set search_path = public
as $$
  select (
    (extract(hour from timezone('Asia/Kolkata', now())) * 60 + extract(minute from timezone('Asia/Kolkata', now()))) >= 600
    and (extract(hour from timezone('Asia/Kolkata', now())) * 60 + extract(minute from timezone('Asia/Kolkata', now()))) < 780
  ) or (
    (extract(hour from timezone('Asia/Kolkata', now())) * 60 + extract(minute from timezone('Asia/Kolkata', now()))) >= 1080
    and (extract(hour from timezone('Asia/Kolkata', now())) * 60 + extract(minute from timezone('Asia/Kolkata', now()))) < 1260
  );
$$;

create or replace function public.normalize_indian_mobile(p_raw text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_digits text;
begin
  if p_raw is null or btrim(p_raw) = '' then
    return null;
  end if;

  v_digits := regexp_replace(p_raw, '\D', '', 'g');

  if length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_digits := substr(v_digits, 3);
  elsif length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := substr(v_digits, 2);
  end if;

  if v_digits ~ '^[6-9][0-9]{9}$' then
    return v_digits;
  end if;

  return null;
end;
$$;

create or replace function public.get_staff_profile(p_clinic_id uuid)
returns public.profiles
language sql
stable
security definer
set search_path = public
as $$
  select p.*
  from public.profiles p
  where p.id = auth.uid()
    and p.clinic_id = p_clinic_id
  limit 1;
$$;

create or replace function public.effective_avg_minutes(p_clinic_id uuid, p_today date)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_default integer;
  v_avg numeric;
  v_count integer;
begin
  select avg_consult_minutes into v_default
  from public.clinic_settings
  where clinic_id = p_clinic_id;

  v_default := coalesce(v_default, 8);

  with recent_completed as (
    select extract(epoch from (consultation_ended_at - consultation_started_at)) / 60.0 as dur_min
    from public.queue_entries
    where clinic_id = p_clinic_id
      and clinic_date = p_today
      and status = 'completed'
      and consultation_started_at is not null
      and consultation_ended_at is not null
      and consultation_ended_at >= consultation_started_at
    order by consultation_ended_at desc
    limit 10
  )
  select count(*), avg(dur_min)
  into v_count, v_avg
  from recent_completed;

  if v_count >= 3 and v_avg is not null then
    return greatest(3, least(30, round(v_avg)::integer));
  end if;

  return greatest(3, least(30, v_default));
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
-- Choice justification (Section 8):
-- Public/anon reads of `clinics` and `clinic_settings` are exposed strictly
-- through `get_public_clinic_state()` RPC rather than direct table SELECTs.
-- That keeps `clinic_settings.updated_by` (staff auth UUID) private and keeps
-- every public endpoint behind one predictable, locked-search_path RPC layer.

alter table public.clinics enable row level security;
alter table public.clinic_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.queue_entries enable row level security;
alter table public.queue_events enable row level security;
alter table public.daily_counters enable row level security;

revoke all on all tables in schema public from anon, authenticated;

-- Authenticated staff can read their own profile row (needed for role check after login).
drop policy if exists "Staff can view own profile" on public.profiles;
create policy "Staff can view own profile"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

-- Authenticated staff can read clinic info only for the clinic assigned in their profile.
drop policy if exists "Staff can view own clinic" on public.clinics;
create policy "Staff can view own clinic"
  on public.clinics
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.clinic_id = clinics.id
    )
  );

-- Authenticated staff can read clinic settings only for their own clinic.
drop policy if exists "Staff can view own clinic settings" on public.clinic_settings;
create policy "Staff can view own clinic settings"
  on public.clinic_settings
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.clinic_id = clinic_settings.clinic_id
    )
  );

-- Authenticated staff can read queue entries only for their own clinic.
-- The anon role has ZERO SELECT policies here, so patients cannot read other patients' rows.
drop policy if exists "Staff can view own clinic queue entries" on public.queue_entries;
create policy "Staff can view own clinic queue entries"
  on public.queue_entries
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.clinic_id = queue_entries.clinic_id
    )
  );

-- Authenticated staff can read audit events only for their own clinic.
drop policy if exists "Staff can view own clinic events" on public.queue_events;
create policy "Staff can view own clinic events"
  on public.queue_events
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.clinic_id = queue_events.clinic_id
    )
  );

-- No direct client SELECT/INSERT/UPDATE on daily_counters; only RPCs touch it.
grant select on public.profiles, public.clinics, public.clinic_settings, public.queue_entries, public.queue_events to authenticated;

-- -----------------------------------------------------------------------------
-- 5. RPC FUNCTIONS (SECURITY DEFINER + LOCKED search_path)
-- -----------------------------------------------------------------------------

create or replace function public.get_public_clinic_state(p_clinic_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := public.kolkata_today();
  v_clinic public.clinics;
  v_settings public.clinic_settings;
  v_current_token integer;
  v_waiting_count integer;
  v_avg integer;
begin
  select * into v_clinic from public.clinics where id = p_clinic_id;
  if not found then
    raise exception 'CLINIC_NOT_FOUND: Clinic not found';
  end if;

  select * into v_settings from public.clinic_settings where clinic_id = p_clinic_id;
  if not found then
    raise exception 'CLINIC_NOT_FOUND: Clinic settings not found';
  end if;

  select token_number into v_current_token
  from public.queue_entries
  where clinic_id = p_clinic_id
    and clinic_date = v_today
    and status = 'in_consultation'
  limit 1;

  select count(*)::integer into v_waiting_count
  from public.queue_entries
  where clinic_id = p_clinic_id
    and clinic_date = v_today
    and status = 'waiting';

  v_avg := public.effective_avg_minutes(p_clinic_id, v_today);

  return jsonb_build_object(
    'clinic', jsonb_build_object(
      'id', v_clinic.id,
      'name', v_clinic.name,
      'doctor_name', v_clinic.doctor_name,
      'speciality', v_clinic.speciality,
      'area', v_clinic.area,
      'timings', v_clinic.timings,
      'full_address', v_clinic.full_address,
      'maps_url', v_clinic.maps_url,
      'clinic_phone', v_clinic.clinic_phone,
      'clinic_whatsapp', v_clinic.clinic_whatsapp,
      'doctor_credentials', v_clinic.doctor_credentials,
      'consultation_fee_note', v_clinic.consultation_fee_note,
      'emergency_disclaimer', v_clinic.emergency_disclaimer,
      'created_at', v_clinic.created_at
    ),
    'settings', jsonb_build_object(
      'clinic_id', v_settings.clinic_id,
      'bookings_open', v_settings.bookings_open,
      'queue_paused', v_settings.queue_paused,
      'session_override', v_settings.session_override,
      'break_duration_minutes', v_settings.break_duration_minutes,
      'delay_notice', v_settings.delay_notice,
      'avg_consult_minutes', v_settings.avg_consult_minutes,
      'updated_at', v_settings.updated_at,
      'updated_by', null
    ),
    'today_date', v_today::text,
    'current_token', v_current_token,
    'waiting_count', v_waiting_count,
    'effective_avg_minutes', v_avg
  );
end;
$$;

create or replace function public.create_token(
  p_clinic_id uuid,
  p_patient_name text,
  p_mobile text,
  p_visit_type text,
  p_source text,
  p_is_priority boolean default false,
  p_whatsapp_opt_in boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := public.kolkata_today();
  v_now timestamptz := now();
  v_name text;
  v_mobile text;
  v_settings public.clinic_settings;
  v_staff public.profiles;
  v_existing public.queue_entries;
  v_next_token integer;
  v_entry public.queue_entries;
  v_priority boolean := false;
  v_ahead integer := 0;
  v_avg integer;
  v_estimate integer;
  v_in_consult integer;
begin
  if p_visit_type not in ('first_visit', 'follow_up', 'report_review', 'other') then
    raise exception 'INVALID_INPUT: Invalid visit type';
  end if;

  if p_source not in ('online', 'walk_in') then
    raise exception 'INVALID_INPUT: Invalid queue source';
  end if;

  v_name := regexp_replace(btrim(coalesce(p_patient_name, '')), '\s+', ' ', 'g');
  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception 'INVALID_INPUT: Patient name must be 2 to 60 characters';
  end if;

  if p_mobile is not null and btrim(p_mobile) <> '' then
    v_mobile := public.normalize_indian_mobile(p_mobile);
    if v_mobile is null then
      raise exception 'INVALID_INPUT: Mobile number must be 10 digits starting with 6-9';
    end if;
  else
    v_mobile := null;
  end if;

  -- Lock clinic settings row to serialize queue checks cleanly.
  select * into v_settings
  from public.clinic_settings
  where clinic_id = p_clinic_id
  for update;

  if not found then
    raise exception 'CLINIC_NOT_FOUND: Clinic not found';
  end if;

  if p_source = 'walk_in' or coalesce(p_is_priority, false) then
    v_staff := public.get_staff_profile(p_clinic_id);
    if v_staff.id is null then
      raise exception 'UNAUTHORIZED: Staff login required for walk-in or priority tokens';
    end if;
    v_priority := coalesce(p_is_priority, false);
  else
    -- Online self-booking always requires mobile, respects bookings_open, and cannot self-assign priority.
    if v_mobile is null then
      raise exception 'INVALID_INPUT: Mobile number is required for online booking';
    end if;
    if v_settings.session_override = 'force_closed' then
      raise exception 'CLINIC_CLOSED: Clinic is currently closed';
    end if;
    if v_settings.session_override = 'auto' and not public.is_kolkata_in_session() then
      raise exception 'OUTSIDE_SESSION: Clinic is outside session hours';
    end if;
    if not v_settings.bookings_open then
      raise exception 'BOOKINGS_PAUSED: New online bookings are currently paused';
    end if;
    v_priority := false;
  end if;

  -- Duplicate active mobile check for today (same clinic + date + active status).
  if v_mobile is not null then
    select * into v_existing
    from public.queue_entries
    where clinic_id = p_clinic_id
      and clinic_date = v_today
      and mobile = v_mobile
      and status in ('waiting', 'in_consultation')
    limit 1;

    if found then
      v_avg := public.effective_avg_minutes(p_clinic_id, v_today);
      return jsonb_build_object(
        'status', 'duplicate',
        'entry_id', v_existing.id,
        'token_number', v_existing.token_number,
        'entry_status', v_existing.status,
        'patients_ahead', 0,
        'estimated_wait_min', 0,
        'estimated_wait_max', 0
      );
    end if;
  end if;

  insert into public.daily_counters (clinic_id, clinic_date, last_token)
  values (p_clinic_id, v_today, 1)
  on conflict (clinic_id, clinic_date)
  do update set last_token = public.daily_counters.last_token + 1
  returning last_token into v_next_token;

  insert into public.queue_entries (
    clinic_id, clinic_date, token_number, patient_name, mobile, visit_type,
    source, status, is_priority, priority_at, whatsapp_opt_in, queued_at, booked_at, created_at, updated_at
  )
  values (
    p_clinic_id,
    v_today,
    v_next_token,
    v_name,
    v_mobile,
    p_visit_type,
    p_source,
    'waiting',
    v_priority,
    case when v_priority then v_now else null end,
    coalesce(p_whatsapp_opt_in, false),
    v_now,
    v_now,
    v_now,
    v_now
  )
  returning * into v_entry;

  insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
  values (
    p_clinic_id,
    v_entry.id,
    case when p_source = 'walk_in' then 'walk_in_created' else 'token_booked' end,
    case
      when p_source <> 'walk_in' then 'patient'
      when v_staff.role = 'admin' then 'reception'
      else v_staff.role
    end,
    case when p_source = 'walk_in' then v_staff.id else null end,
    jsonb_build_object('token_number', v_entry.token_number, 'source', p_source, 'is_priority', v_priority),
    v_now
  );

  select count(*)::integer into v_in_consult
  from public.queue_entries
  where clinic_id = p_clinic_id and clinic_date = v_today and status = 'in_consultation';

  select count(*)::integer into v_ahead
  from public.queue_entries
  where clinic_id = p_clinic_id
    and clinic_date = v_today
    and status = 'waiting'
    and id <> v_entry.id
    and (
      (v_entry.is_priority and is_priority and (priority_at, token_number) < (v_entry.priority_at, v_entry.token_number))
      or (not v_entry.is_priority and (is_priority or (queued_at, token_number) < (v_entry.queued_at, v_entry.token_number)))
    );

  v_ahead := v_ahead + v_in_consult;
  v_avg := public.effective_avg_minutes(p_clinic_id, v_today);
  v_estimate := v_ahead * v_avg;

  return jsonb_build_object(
    'status', 'created',
    'entry_id', v_entry.id,
    'token_number', v_entry.token_number,
    'entry_status', v_entry.status,
    'patients_ahead', v_ahead,
    'estimated_wait_min', greatest(0, round(v_estimate * 0.8)::integer),
    'estimated_wait_max', round(v_estimate * 1.2)::integer + 2
  );
end;
$$;

create or replace function public.get_tracking(p_entry_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := public.kolkata_today();
  v_entry public.queue_entries;
  v_clinic public.clinics;
  v_settings public.clinic_settings;
  v_current_token integer;
  v_waiting_count integer;
  v_ahead integer := null;
  v_in_consult integer := 0;
  v_avg integer;
  v_first_name text;
begin
  select * into v_entry from public.queue_entries where id = p_entry_id;
  if not found then
    return null;
  end if;

  select * into v_clinic from public.clinics where id = v_entry.clinic_id;
  select * into v_settings from public.clinic_settings where clinic_id = v_entry.clinic_id;

  select token_number into v_current_token
  from public.queue_entries
  where clinic_id = v_entry.clinic_id
    and clinic_date = v_today
    and status = 'in_consultation'
  limit 1;

  select count(*)::integer into v_waiting_count
  from public.queue_entries
  where clinic_id = v_entry.clinic_id
    and clinic_date = v_today
    and status = 'waiting';

  v_avg := public.effective_avg_minutes(v_entry.clinic_id, v_today);

  if v_entry.clinic_date = v_today then
    if v_entry.status = 'in_consultation' then
      v_ahead := 0;
    elsif v_entry.status = 'waiting' then
      if v_current_token is not null then
        v_in_consult := 1;
      end if;

      select count(*)::integer into v_ahead
      from public.queue_entries
      where clinic_id = v_entry.clinic_id
        and clinic_date = v_today
        and status = 'waiting'
        and id <> v_entry.id
        and (
          (v_entry.is_priority and is_priority and (priority_at, token_number) < (v_entry.priority_at, v_entry.token_number))
          or (not v_entry.is_priority and (is_priority or (queued_at, token_number) < (v_entry.queued_at, v_entry.token_number)))
        );

      v_ahead := v_ahead + v_in_consult;
    end if;
  end if;

  v_first_name := split_part(btrim(v_entry.patient_name), ' ', 1);

  return jsonb_build_object(
    'entry', jsonb_build_object(
      'id', v_entry.id,
      'clinic_id', v_entry.clinic_id,
      'clinic_date', v_entry.clinic_date::text,
      'token_number', v_entry.token_number,
      'first_name', v_first_name,
      'visit_type', v_entry.visit_type,
      'source', v_entry.source,
      'status', v_entry.status,
      'is_priority', v_entry.is_priority,
      'whatsapp_opt_in', v_entry.whatsapp_opt_in,
      'booked_at', v_entry.booked_at,
      'consultation_started_at', v_entry.consultation_started_at,
      'consultation_ended_at', v_entry.consultation_ended_at
    ),
    'clinic', jsonb_build_object(
      'id', v_clinic.id,
      'name', v_clinic.name,
      'doctor_name', v_clinic.doctor_name,
      'speciality', v_clinic.speciality,
      'area', v_clinic.area,
      'timings', v_clinic.timings,
      'full_address', v_clinic.full_address,
      'maps_url', v_clinic.maps_url,
      'clinic_phone', v_clinic.clinic_phone,
      'clinic_whatsapp', v_clinic.clinic_whatsapp,
      'doctor_credentials', v_clinic.doctor_credentials,
      'consultation_fee_note', v_clinic.consultation_fee_note,
      'emergency_disclaimer', v_clinic.emergency_disclaimer,
      'created_at', v_clinic.created_at
    ),
    'settings', jsonb_build_object(
      'clinic_id', v_settings.clinic_id,
      'bookings_open', v_settings.bookings_open,
      'queue_paused', v_settings.queue_paused,
      'session_override', v_settings.session_override,
      'break_duration_minutes', v_settings.break_duration_minutes,
      'delay_notice', v_settings.delay_notice,
      'avg_consult_minutes', v_settings.avg_consult_minutes,
      'updated_at', v_settings.updated_at,
      'updated_by', null
    ),
    'today_date', v_today::text,
    'is_previous_day', (v_entry.clinic_date <> v_today),
    'current_token', v_current_token,
    'waiting_count', v_waiting_count,
    'patients_ahead', v_ahead,
    'effective_avg_minutes', v_avg
  );
end;
$$;

create or replace function public.call_next(p_clinic_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff public.profiles;
  v_settings public.clinic_settings;
  v_today date := public.kolkata_today();
  v_now timestamptz := now();
  v_current public.queue_entries;
  v_next public.queue_entries;
  v_prev jsonb := '[]'::jsonb;
begin
  v_staff := public.get_staff_profile(p_clinic_id);
  if v_staff.id is null then
    raise exception 'UNAUTHORIZED: Staff access required';
  end if;

  select * into v_settings
  from public.clinic_settings
  where clinic_id = p_clinic_id
  for update;

  select * into v_current
  from public.queue_entries
  where clinic_id = p_clinic_id
    and clinic_date = v_today
    and status = 'in_consultation'
  for update;

  select * into v_next
  from public.queue_entries
  where clinic_id = p_clinic_id
    and clinic_date = v_today
    and status = 'waiting'
  order by is_priority desc, priority_at asc nulls last, queued_at asc, token_number asc
  limit 1
  for update;

  if v_next.id is not null and v_settings.queue_paused then
    raise exception 'QUEUE_PAUSED: Consultation is currently paused by the doctor';
  end if;

  if v_current.id is null and v_next.id is null then
    raise exception 'NOTHING_TO_CALL: No patients waiting in the queue';
  end if;

  if v_current.id is not null then
    v_prev := v_prev || jsonb_build_array(to_jsonb(v_current));
  end if;
  if v_next.id is not null then
    v_prev := v_prev || jsonb_build_array(to_jsonb(v_next));
  end if;

  if v_current.id is not null then
    update public.queue_entries
    set status = 'completed',
        consultation_ended_at = v_now,
        updated_at = v_now
    where id = v_current.id;

    insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
    values (
      p_clinic_id,
      v_current.id,
      'consultation_completed',
      case when v_staff.role = 'admin' then 'reception' else v_staff.role end,
      v_staff.id,
      jsonb_build_object('token_number', v_current.token_number, 'staff_role', v_staff.role),
      v_now
    );
  end if;

  if v_next.id is not null then
    update public.queue_entries
    set status = 'in_consultation',
        consultation_started_at = v_now,
        updated_at = v_now
    where id = v_next.id;

    insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
    values (
      p_clinic_id,
      v_next.id,
      'consultation_started',
      case when v_staff.role = 'admin' then 'reception' else v_staff.role end,
      v_staff.id,
      jsonb_build_object('token_number', v_next.token_number, 'staff_role', v_staff.role),
      v_now
    );
  end if;

  return jsonb_build_object(
    'completed_id', v_current.id,
    'called_id', v_next.id,
    'previous_entries', v_prev
  );
end;
$$;

create or replace function public.update_entry_status(p_entry_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.queue_entries;
  v_staff public.profiles;
  v_now timestamptz := now();
  v_prev jsonb;
  v_new_status text;
  v_actor text;
  v_actor_id uuid;
begin
  if p_action not in ('skip', 'no_show', 'requeue', 'priority', 'unpriority', 'cancel') then
    raise exception 'INVALID_INPUT: Unsupported entry action';
  end if;

  select * into v_entry
  from public.queue_entries
  where id = p_entry_id
  for update;

  if not found then
    raise exception 'NOT_FOUND: Token entry not found';
  end if;

  if v_entry.clinic_date <> public.kolkata_today() then
    raise exception 'INVALID_TRANSITION: Tokens from a previous day cannot be modified';
  end if;

  if p_action = 'cancel' then
    if v_entry.status <> 'waiting' then
      raise exception 'INVALID_TRANSITION: Only waiting tokens can be cancelled';
    end if;
    v_actor := 'patient';
    v_actor_id := null;
  else
    v_staff := public.get_staff_profile(v_entry.clinic_id);
    if v_staff.id is null then
      raise exception 'UNAUTHORIZED: Staff login required';
    end if;
    v_actor := case when v_staff.role = 'admin' then 'reception' else v_staff.role end;
    v_actor_id := v_staff.id;
  end if;

  v_prev := jsonb_build_array(to_jsonb(v_entry));

  if p_action in ('skip', 'no_show') then
    if v_entry.status not in ('waiting', 'in_consultation') then
      raise exception 'INVALID_TRANSITION: Can only mark active patients';
    end if;
    v_new_status := p_action;
    update public.queue_entries
    set status = v_new_status,
        is_priority = false,
        priority_at = null,
        updated_at = v_now
    where id = v_entry.id;

  elsif p_action = 'cancel' then
    v_new_status := 'cancelled';
    update public.queue_entries
    set status = 'cancelled',
        is_priority = false,
        priority_at = null,
        updated_at = v_now
    where id = v_entry.id;

  elsif p_action = 'requeue' then
    if v_entry.status <> 'skipped' then
      raise exception 'INVALID_TRANSITION: Only skipped tokens can be re-queued';
    end if;
    v_new_status := 'waiting';
    update public.queue_entries
    set status = 'waiting',
        is_priority = false,
        priority_at = null,
        queued_at = v_now,
        updated_at = v_now
    where id = v_entry.id;

  elsif p_action = 'priority' then
    if v_entry.status <> 'waiting' then
      raise exception 'INVALID_TRANSITION: Only waiting patients can receive emergency priority';
    end if;
    v_new_status := 'waiting';
    update public.queue_entries
    set is_priority = true,
        priority_at = coalesce(v_entry.priority_at, v_now),
        updated_at = v_now
    where id = v_entry.id;

  elsif p_action = 'unpriority' then
    if v_entry.status <> 'waiting' then
      raise exception 'INVALID_TRANSITION: Only waiting patients can have priority removed';
    end if;
    v_new_status := 'waiting';
    update public.queue_entries
    set is_priority = false,
        priority_at = null,
        updated_at = v_now
    where id = v_entry.id;
  end if;

  insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
  values (
    v_entry.clinic_id,
    v_entry.id,
    'status_' || p_action,
    v_actor,
    v_actor_id,
    jsonb_build_object('token_number', v_entry.token_number, 'from_status', v_entry.status, 'to_status', v_new_status),
    v_now
  );

  return jsonb_build_object(
    'entry_id', v_entry.id,
    'status', v_new_status,
    'previous_entries', v_prev
  );
end;
$$;

create or replace function public.undo_queue_action(p_clinic_id uuid, p_snapshot jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff public.profiles;
  v_today date := public.kolkata_today();
  v_now timestamptz := now();
  v_item jsonb;
  v_id uuid;
  v_target_status text;
  v_existing public.queue_entries;
begin
  v_staff := public.get_staff_profile(p_clinic_id);
  if v_staff.id is null then
    raise exception 'UNAUTHORIZED: Staff login required';
  end if;

  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'array' or jsonb_array_length(p_snapshot) = 0 then
    raise exception 'INVALID_INPUT: Empty undo snapshot';
  end if;

  -- First pass: revert entries whose target status is NOT in_consultation so the
  -- one-in-consultation partial unique index is never momentarily violated.
  for v_item in select * from jsonb_array_elements(p_snapshot)
  loop
    v_id := (v_item->>'id')::uuid;
    v_target_status := v_item->>'status';
    if v_target_status <> 'in_consultation' then
      select * into v_existing from public.queue_entries where id = v_id and clinic_id = p_clinic_id for update;
      if not found or v_existing.clinic_date <> v_today then
        raise exception 'INVALID_SNAPSHOT: Entry no longer belongs to today''s clinic queue';
      end if;

      update public.queue_entries
      set status = v_target_status,
          is_priority = coalesce((v_item->>'is_priority')::boolean, false),
          priority_at = nullif(v_item->>'priority_at', '')::timestamptz,
          queued_at = (v_item->>'queued_at')::timestamptz,
          consultation_started_at = nullif(v_item->>'consultation_started_at', '')::timestamptz,
          consultation_ended_at = nullif(v_item->>'consultation_ended_at', '')::timestamptz,
          updated_at = v_now
      where id = v_id;
    end if;
  end loop;

  -- Second pass: revert any entry returning to in_consultation.
  for v_item in select * from jsonb_array_elements(p_snapshot)
  loop
    v_id := (v_item->>'id')::uuid;
    v_target_status := v_item->>'status';
    if v_target_status = 'in_consultation' then
      select * into v_existing from public.queue_entries where id = v_id and clinic_id = p_clinic_id for update;
      if not found or v_existing.clinic_date <> v_today then
        raise exception 'INVALID_SNAPSHOT: Entry no longer belongs to today''s clinic queue';
      end if;

      update public.queue_entries
      set status = 'in_consultation',
          is_priority = coalesce((v_item->>'is_priority')::boolean, false),
          priority_at = nullif(v_item->>'priority_at', '')::timestamptz,
          queued_at = (v_item->>'queued_at')::timestamptz,
          consultation_started_at = nullif(v_item->>'consultation_started_at', '')::timestamptz,
          consultation_ended_at = nullif(v_item->>'consultation_ended_at', '')::timestamptz,
          updated_at = v_now
      where id = v_id;
    end if;
  end loop;

  insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
  values (
    p_clinic_id,
    ((p_snapshot->0)->>'id')::uuid,
    'undo',
    case when v_staff.role = 'admin' then 'reception' else v_staff.role end,
    v_staff.id,
    jsonb_build_object('restored_count', jsonb_array_length(p_snapshot), 'staff_role', v_staff.role),
    v_now
  );

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.log_mobile_reveal(p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.queue_entries;
  v_staff public.profiles;
  v_now timestamptz := now();
begin
  select * into v_entry from public.queue_entries where id = p_entry_id;
  if not found then
    raise exception 'NOT_FOUND: Token entry not found';
  end if;

  v_staff := public.get_staff_profile(v_entry.clinic_id);
  if v_staff.id is null or v_staff.role not in ('reception', 'admin') then
    raise exception 'FORBIDDEN: Only reception or admin can reveal patient mobile numbers';
  end if;

  insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
  values (
    v_entry.clinic_id,
    v_entry.id,
    'mobile_revealed',
    'reception',
    v_staff.id,
    jsonb_build_object('token_number', v_entry.token_number, 'staff_role', v_staff.role),
    v_now
  );

  return jsonb_build_object('mobile', v_entry.mobile);
end;
$$;

create or replace function public.update_clinic_settings(
  p_clinic_id uuid,
  p_bookings_open boolean default null,
  p_queue_paused boolean default null,
  p_delay_notice text default null,
  p_clear_delay_notice boolean default false,
  p_avg_consult_minutes integer default null,
  p_session_override text default null,
  p_break_duration_minutes integer default null,
  p_clear_break_duration boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff public.profiles;
  v_now timestamptz := now();
  v_notice text;
  v_updated public.clinic_settings;
begin
  v_staff := public.get_staff_profile(p_clinic_id);
  if v_staff.id is null then
    raise exception 'UNAUTHORIZED: Staff login required';
  end if;

  -- Enforce role-based permissions:
  -- reception/admin can pause/resume bookings; doctor/admin can control session, pause queue, set avg minutes, or post notices.
  if p_bookings_open is not null and v_staff.role not in ('reception', 'admin') then
    raise exception 'FORBIDDEN: Only reception or admin can toggle bookings';
  end if;

  if (
    p_queue_paused is not null
    or p_delay_notice is not null
    or p_clear_delay_notice
    or p_avg_consult_minutes is not null
    or p_session_override is not null
    or p_break_duration_minutes is not null
    or p_clear_break_duration
  ) and v_staff.role not in ('doctor', 'admin') then
    raise exception 'FORBIDDEN: Only doctor or admin can change consultation settings';
  end if;

  if p_session_override is not null and p_session_override not in ('auto', 'force_open', 'force_closed') then
    raise exception 'INVALID_INPUT: Invalid session override';
  end if;

  if p_break_duration_minutes is not null and (p_break_duration_minutes < 5 or p_break_duration_minutes > 120) then
    raise exception 'INVALID_INPUT: Break duration must be between 5 and 120 minutes';
  end if;

  if p_avg_consult_minutes is not null and (p_avg_consult_minutes < 3 or p_avg_consult_minutes > 30) then
    raise exception 'INVALID_INPUT: Average consultation minutes must be between 3 and 30';
  end if;

  if p_clear_delay_notice then
    v_notice := '';
  elsif p_delay_notice is not null then
    v_notice := btrim(p_delay_notice);
    if char_length(v_notice) > 120 then
      raise exception 'INVALID_INPUT: Delay notice cannot exceed 120 characters';
    end if;
  end if;

  update public.clinic_settings
  set bookings_open = coalesce(p_bookings_open, bookings_open),
      queue_paused = coalesce(p_queue_paused, queue_paused),
      session_override = coalesce(p_session_override, session_override),
      break_duration_minutes = case
        when p_clear_break_duration then null
        when p_break_duration_minutes is not null then p_break_duration_minutes
        else break_duration_minutes
      end,
      delay_notice = case
        when p_clear_delay_notice then ''
        when p_delay_notice is not null then v_notice
        else delay_notice
      end,
      avg_consult_minutes = coalesce(p_avg_consult_minutes, avg_consult_minutes),
      updated_at = v_now,
      updated_by = v_staff.id
  where clinic_id = p_clinic_id
  returning * into v_updated;

  insert into public.queue_events (clinic_id, entry_id, event_type, actor, actor_id, metadata, created_at)
  values (
    p_clinic_id,
    null,
    'settings_updated',
    case
      when v_staff.role = 'admin' and p_bookings_open is not null and p_queue_paused is null and p_delay_notice is null and not p_clear_delay_notice and p_avg_consult_minutes is null and p_session_override is null then 'reception'
      when v_staff.role = 'admin' then 'doctor'
      else v_staff.role
    end,
    v_staff.id,
    jsonb_build_object(
      'bookings_open', v_updated.bookings_open,
      'queue_paused', v_updated.queue_paused,
      'session_override', v_updated.session_override,
      'break_duration_minutes', v_updated.break_duration_minutes,
      'avg_consult_minutes', v_updated.avg_consult_minutes,
      'has_delay_notice', (v_updated.delay_notice <> ''),
      'staff_role', v_staff.role
    ),
    v_now
  );

  return jsonb_build_object(
    'clinic_id', v_updated.clinic_id,
    'bookings_open', v_updated.bookings_open,
    'queue_paused', v_updated.queue_paused,
    'session_override', v_updated.session_override,
    'break_duration_minutes', v_updated.break_duration_minutes,
    'delay_notice', v_updated.delay_notice,
    'avg_consult_minutes', v_updated.avg_consult_minutes,
    'updated_at', v_updated.updated_at,
    'updated_by', v_updated.updated_by
  );
end;
$$;

create or replace function public.update_clinic_profile(
  p_clinic_id uuid,
  p_full_address text default null,
  p_maps_url text default null,
  p_clinic_phone text default null,
  p_clinic_whatsapp text default null,
  p_doctor_credentials text default null,
  p_consultation_fee_note text default null,
  p_emergency_disclaimer text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff public.profiles;
  v_updated public.clinics;
begin
  v_staff := public.get_staff_profile(p_clinic_id);
  if v_staff.id is null or v_staff.role not in ('doctor', 'admin') then
    raise exception 'FORBIDDEN: Only doctor or admin can update clinic contact details';
  end if;

  update public.clinics
  set full_address = coalesce(btrim(p_full_address), full_address),
      maps_url = coalesce(btrim(p_maps_url), maps_url),
      clinic_phone = coalesce(btrim(p_clinic_phone), clinic_phone),
      clinic_whatsapp = coalesce(btrim(p_clinic_whatsapp), clinic_whatsapp),
      doctor_credentials = coalesce(btrim(p_doctor_credentials), doctor_credentials),
      consultation_fee_note = coalesce(btrim(p_consultation_fee_note), consultation_fee_note),
      emergency_disclaimer = coalesce(btrim(p_emergency_disclaimer), emergency_disclaimer)
  where id = p_clinic_id
  returning * into v_updated;

  return to_jsonb(v_updated);
end;
$$;

-- Restrict RPC execute permissions explicitly.
revoke all on function public.get_public_clinic_state(uuid) from public;
revoke all on function public.create_token(uuid, text, text, text, text, boolean, boolean) from public;
revoke all on function public.get_tracking(uuid) from public;
revoke all on function public.call_next(uuid) from public;
revoke all on function public.update_entry_status(uuid, text) from public;
revoke all on function public.undo_queue_action(uuid, jsonb) from public;
revoke all on function public.log_mobile_reveal(uuid) from public;
revoke all on function public.update_clinic_settings(uuid, boolean, boolean, text, boolean, integer, text, integer, boolean) from public;
revoke all on function public.update_clinic_profile(uuid, text, text, text, text, text, text, text) from public;

grant execute on function public.get_public_clinic_state(uuid) to anon, authenticated;
grant execute on function public.create_token(uuid, text, text, text, text, boolean, boolean) to anon, authenticated;
grant execute on function public.get_tracking(uuid) to anon, authenticated;
grant execute on function public.update_entry_status(uuid, text) to anon, authenticated;
grant execute on function public.call_next(uuid) to authenticated;
grant execute on function public.undo_queue_action(uuid, jsonb) to authenticated;
grant execute on function public.log_mobile_reveal(uuid) to authenticated;
grant execute on function public.update_clinic_settings(uuid, boolean, boolean, text, boolean, integer, text, integer, boolean) to authenticated;
grant execute on function public.update_clinic_profile(uuid, text, text, text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. REALTIME PUBLICATION
-- -----------------------------------------------------------------------------
-- Staff clients (authenticated) subscribe to Postgres Changes on queue_entries and
-- clinic_settings (filtered by RLS to their clinic_id).
-- Public patient tracking pages NEVER subscribe directly to queue_entries; instead
-- the frontend broadcasts non-PII pings (clinic_id, current_token, waiting_count,
-- updated_at) over Realtime Broadcast (`clinic-public:<clinic_id>`) and falls back
-- to a 10-second `get_tracking` RPC poll.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queue_entries'
  ) then
    alter publication supabase_realtime add table public.queue_entries;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clinic_settings'
  ) then
    alter publication supabase_realtime add table public.clinic_settings;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 7. SEED ONE CLINIC + SETTINGS (NO FAKE PATIENT ROWS IN PRODUCTION)
-- -----------------------------------------------------------------------------
insert into public.clinics (
  id, name, doctor_name, speciality, area, timings,
  full_address, doctor_credentials, consultation_fee_note, emergency_disclaimer
)
values (
  '11111111-1111-4111-8111-111111111111',
  'Sunrise Family Clinic',
  'Dr. A. Sharma',
  'General Physician',
  'Ghaziabad',
  '10:00 AM–1:00 PM and 6:00–9:00 PM',
  '[Placeholder Address — Update in Clinic Settings]',
  '[Placeholder Credentials — Update in Clinic Settings]',
  '[Placeholder Fee Note — Fee paid at clinic desk]',
  'For medical emergencies, go to the nearest emergency hospital immediately — do not wait in an online queue.'
)
on conflict (id) do nothing;

insert into public.clinic_settings (clinic_id, bookings_open, queue_paused, delay_notice, avg_consult_minutes)
values (
  '11111111-1111-4111-8111-111111111111',
  true,
  false,
  '',
  8
)
on conflict (clinic_id) do nothing;

-- -----------------------------------------------------------------------------
-- 8. MANUAL STAFF SETUP INSTRUCTIONS (RUN AFTER CREATING AUTH USERS)
-- -----------------------------------------------------------------------------
-- 1. In Supabase Dashboard -> Authentication -> Users -> Add user:
--    Create staff accounts (e.g., reception@..., doctor@..., or one admin account).
-- 2. Copy each user's UUID from Authentication -> Users, then run:
--
--    insert into public.profiles (id, clinic_id, role, display_name)
--    values
--      ('<RECEPTION_USER_UUID>', '11111111-1111-4111-8111-111111111111', 'reception', 'Front Desk'),
--      ('<DOCTOR_USER_UUID>',    '11111111-1111-4111-8111-111111111111', 'doctor',    'Dr. A. Sharma');
--
--    Tip: Using role 'admin' allows one account to operate both /reception and /doctor.
