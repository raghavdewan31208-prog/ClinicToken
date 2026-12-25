import { MessageCircle, RotateCcw, SkipForward, UserX, Zap } from 'lucide-react';
import type { QueueEntry } from '../types';
import { EntryStatusBadge, PriorityBadge } from './StatusBadge';
import { getPatientCopy } from '../lib/i18n';
import { formatDurationMinutes, formatKolkataTime, minutesBetween } from '../lib/timeUtils';
import { computeWaitRange } from '../lib/queueLogic';
import { buildPatientUpdateWhatsAppUrl } from '../lib/whatsapp';

interface QueueListProps {
  entries: QueueEntry[];
  tab: 'waiting' | 'completed' | 'skipped_noshow';
  clinicName: string;
  hasInConsultation: boolean;
  effectiveAvgMinutes: number;
  disabledActions: boolean;
  onAction: (entry: QueueEntry, action: 'priority' | 'unpriority' | 'skip' | 'no_show' | 'requeue') => void;
}

export function QueueList({
  entries,
  tab,
  clinicName,
  hasInConsultation,
  effectiveAvgMinutes,
  disabledActions,
  onAction,
}: QueueListProps) {
  const copy = getPatientCopy('en');
  const nowIso = new Date().toISOString();

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
        {tab === 'waiting'
          ? 'No waiting patients match this view.'
          : tab === 'completed'
            ? 'No completed consultations match this view yet.'
            : 'No skipped or no-show patients.'}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {entries.map((entry, idx) => {
        const position = tab === 'waiting' ? idx + 1 : null;
        const patientsAhead = tab === 'waiting' ? idx + (hasInConsultation ? 1 : 0) : null;
        const waitRange =
          patientsAhead !== null ? computeWaitRange(patientsAhead, effectiveAvgMinutes) : null;
        const waitRangeText = waitRange
          ? waitRange.is_next
            ? "You're next"
            : `${waitRange.low}–${waitRange.high} min`
          : '—';

        const waitedMins = minutesBetween(entry.booked_at, nowIso);
        const whatsAppUrl = buildPatientUpdateWhatsAppUrl({
          mobile: entry.mobile,
          clinicName,
          tokenNumber: entry.token_number,
          patientsAhead,
          waitRangeText,
        });

        return (
          <article
            key={entry.id}
            className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {position !== null && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                    Pos #{position}
                  </span>
                )}
                <span className="text-base font-extrabold text-slate-900">
                  Token #{entry.token_number}
                </span>
                <span className="truncate text-base font-semibold text-slate-800">
                  {entry.patient_name}
                </span>
                <EntryStatusBadge
                  status={entry.status}
                  isNext={tab === 'waiting' && patientsAhead === 0}
                  lang="en"
                />
                {entry.is_priority && entry.status === 'waiting' && <PriorityBadge />}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>{copy.visitType[entry.visit_type]}</span>
                <span>·</span>
                <span className="font-medium text-slate-700">
                  {entry.source === 'online' ? 'Online' : 'Walk-in'}
                </span>
                <span>·</span>
                <span>Booked {formatKolkataTime(entry.booked_at)}</span>
                {entry.status === 'waiting' && (
                  <>
                    <span>·</span>
                    <span className="font-medium text-slate-700">
                      Waited {formatDurationMinutes(waitedMins)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {entry.status === 'waiting' && (
                <>
                  <button
                    type="button"
                    disabled={disabledActions}
                    onClick={() => onAction(entry, entry.is_priority ? 'unpriority' : 'priority')}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      entry.is_priority
                        ? 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200'
                        : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{entry.is_priority ? 'Remove Priority' : 'Emergency Priority'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={disabledActions}
                    onClick={() => onAction(entry, 'skip')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Skip</span>
                  </button>

                  <button
                    type="button"
                    disabled={disabledActions}
                    onClick={() => onAction(entry, 'no_show')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                  >
                    <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>No-show</span>
                  </button>
                </>
              )}

              {entry.status === 'skipped' && (
                <button
                  type="button"
                  disabled={disabledActions}
                  onClick={() => onAction(entry, 'requeue')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Re-queue</span>
                </button>
              )}

              {(entry.status === 'waiting' || entry.status === 'skipped') && (
                whatsAppUrl ? (
                  <a
                    href={whatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open WhatsApp with pre-filled queue update"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="No mobile number recorded for this walk-in patient"
                    aria-label="WhatsApp unavailable — no mobile number"
                    className="inline-flex min-h-[40px] cursor-not-allowed items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-400"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </button>
                )
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
