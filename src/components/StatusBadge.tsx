import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  SkipForward,
  Stethoscope,
  XCircle,
  Zap,
} from 'lucide-react';
import type { ClinicStatus, EntryStatus, Language } from '../types';
import { getPatientCopy } from '../lib/i18n';

interface EntryBadgeProps {
  status: EntryStatus;
  isNext?: boolean;
  lang?: Language;
}

export function EntryStatusBadge({ status, isNext = false, lang = 'en' }: EntryBadgeProps) {
  const copy = getPatientCopy(lang);
  const key = status === 'waiting' && isNext ? 'you_are_next' : status;
  const label = copy.entryStatusLabel[key];

  switch (key) {
    case 'you_are_next':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-700 bg-teal-700 px-3 py-1 text-xs font-semibold text-white">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'waiting':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'in_consultation':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'skipped':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'no_show':
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-800">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
  }
}

interface ClinicBadgeProps {
  status: ClinicStatus;
  lang?: Language;
}

export function ClinicStatusBadge({ status, lang = 'en' }: ClinicBadgeProps) {
  const copy = getPatientCopy(lang);
  const label = copy.clinicStatus[status];

  switch (status) {
    case 'open':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'bookings_paused':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'queue_paused':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
    case 'closed':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-800">
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      );
  }
}

export function PriorityBadge({ label = 'Priority' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
      <Zap className="h-3 w-3" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
