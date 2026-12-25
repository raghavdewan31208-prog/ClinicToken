import type { ClinicSessionInfo } from '../types';

const IST_TIMEZONE = 'Asia/Kolkata';

const datePartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const time24PartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: IST_TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const displayDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function toDate(isoOrDate: string | Date): Date {
  return isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata regardless of the user's browser timezone.
 * Using formatToParts prevents locale-dependent separator differences.
 */
export function getKolkataDateString(date: Date = new Date()): string {
  const parts = datePartsFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Returns minutes elapsed since 00:00 IST (0..1439) regardless of browser timezone.
 */
export function getKolkataMinutesSinceMidnight(date: Date = new Date()): number {
  const parts = time24PartsFormatter.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

/**
 * Evaluates fixed clinic session windows in IST:
 * - Morning: 10:00 AM (600m) to 1:00 PM (780m)
 * - Evening: 6:00 PM (1080m) to 9:00 PM (1260m)
 */
export function getClinicSessionInfo(now: Date = new Date()): ClinicSessionInfo {
  const mins = getKolkataMinutesSinceMidnight(now);

  if (mins >= 10 * 60 && mins < 13 * 60) {
    return {
      in_session: true,
      current_session: 'morning',
      phase: 'morning',
      next_session_label_en: 'Today at 6:00 PM',
      next_session_label_hi: 'आज शाम 6:00 बजे',
    };
  }

  if (mins >= 18 * 60 && mins < 21 * 60) {
    return {
      in_session: true,
      current_session: 'evening',
      phase: 'evening',
      next_session_label_en: 'Tomorrow at 10:00 AM',
      next_session_label_hi: 'कल सुबह 10:00 बजे',
    };
  }

  if (mins < 10 * 60) {
    return {
      in_session: false,
      current_session: null,
      phase: 'before_morning',
      next_session_label_en: 'Today at 10:00 AM',
      next_session_label_hi: 'आज सुबह 10:00 बजे',
    };
  }

  if (mins < 18 * 60) {
    return {
      in_session: false,
      current_session: null,
      phase: 'lunch_gap',
      next_session_label_en: 'Today at 6:00 PM',
      next_session_label_hi: 'आज शाम 6:00 बजे',
    };
  }

  return {
    in_session: false,
    current_session: null,
    phase: 'after_closing',
    next_session_label_en: 'Tomorrow at 10:00 AM',
    next_session_label_hi: 'कल सुबह 10:00 बजे',
  };
}

/**
 * Formats an instant in 12-hour AM/PM clock time in Asia/Kolkata (e.g. "7:20 PM").
 */
export function formatKolkataTime(isoOrDate: string | Date): string {
  const date = toDate(isoOrDate);
  if (Number.isNaN(date.getTime())) return '—';
  return timeFormatter.format(date).replace(/\s?(am|pm)$/i, (m) => m.toUpperCase());
}

/**
 * Formats a YYYY-MM-DD clinic date safely at noon IST to avoid timezone shifts.
 */
export function formatKolkataDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const noonIst = new Date(`${dateStr}T12:00:00+05:30`);
  if (Number.isNaN(noonIst.getTime())) return dateStr;
  return displayDateFormatter.format(noonIst);
}

/**
 * Returns a new Date shifted by `minutes` without mutating the original Date.
 */
export function addMinutes(isoOrDate: string | Date, minutes: number): Date {
  const date = toDate(isoOrDate);
  return new Date(date.getTime() + minutes * 60_000);
}

/**
 * Returns rounded non-negative whole minutes between two ISO timestamps.
 */
export function minutesBetween(startIso: string, endIso: string): number {
  const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) return 0;
  return Math.round(diffMs / 60_000);
}

/**
 * Formats elapsed waiting/consultation minutes for reception dashboards.
 */
export function formatDurationMinutes(minutes: number): string {
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}
