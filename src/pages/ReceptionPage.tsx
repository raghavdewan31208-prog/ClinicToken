import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  SkipForward,
  Stethoscope,
  UserX,
} from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { OfflineBanner } from '../components/OfflineBanner';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PriorityBadge } from '../components/StatusBadge';
import { QueueList } from '../components/QueueList';
import { WalkInForm } from '../components/WalkInForm';
import {
  computeEffectiveAvgMinutes,
  computeExpectedFinish,
  getActiveInConsultation,
  maskMobile,
  sortWaitingEntries,
} from '../lib/queueLogic';
import { getPatientCopy } from '../lib/i18n';
import {
  formatDurationMinutes,
  formatKolkataTime,
  getKolkataDateString,
  minutesBetween,
} from '../lib/timeUtils';
import { getConfiguredClinicWhatsApp } from '../lib/supabaseClient';
import { usePageMeta } from '../lib/usePageMeta';
import type { QueueEntry } from '../types';

type PendingConfirm =
  | { kind: 'call_next_with_current'; current: QueueEntry; next: QueueEntry }
  | { kind: 'mark_done'; current: QueueEntry }
  | { kind: 'skip'; entry: QueueEntry }
  | { kind: 'no_show'; entry: QueueEntry }
  | { kind: 'reset_demo' }
  | null;

export function ReceptionPage() {
  const {
    mode,
    isOnline,
    loading,
    error,
    retryLoad,
    clinic,
    settings,
    todayEntries,
    staffProfile,
    addWalkInToken,
    callNext,
    performEntryAction,
    revealMobileWithAudit,
    updateSettings,
    resetDemo,
  } = useQueue();

  usePageMeta('Reception Dashboard — NoWait Clinic', 'en');
  const copy = getPatientCopy('en');

  const [tab, setTab] = useState<'waiting' | 'completed' | 'skipped_noshow'>('waiting');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedMobile, setRevealedMobile] = useState<{ entryId: string; mobile: string | null } | null>(null);
  const [revealBusy, setRevealBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<PendingConfirm>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const todayDate = getKolkataDateString();
  const offlineBlocked = mode === 'supabase' && !isOnline;
  const canToggleBookings =
    mode === 'demo' ||
    staffProfile?.role === 'reception' ||
    staffProfile?.role === 'admin';
  const canRevealMobile = canToggleBookings;
  const clinicWhatsAppConfigured = Boolean(
    clinic?.clinic_whatsapp?.trim() || getConfiguredClinicWhatsApp()
  );

  const current = useMemo(
    () => getActiveInConsultation(todayEntries, todayDate),
    [todayEntries, todayDate]
  );

  const waitingEntries = useMemo(
    () => sortWaitingEntries(todayEntries, todayDate),
    [todayEntries, todayDate]
  );

  const completedEntries = useMemo(
    () =>
      todayEntries
        .filter((e) => e.status === 'completed')
        .sort((a, b) => (b.consultation_ended_at ?? '').localeCompare(a.consultation_ended_at ?? '')),
    [todayEntries]
  );

  const skippedNoshowEntries = useMemo(
    () =>
      todayEntries
        .filter((e) => e.status === 'skipped' || e.status === 'no_show' || e.status === 'cancelled')
        .sort((a, b) => b.token_number - a.token_number),
    [todayEntries]
  );

  const effectiveAvg = useMemo(
    () => computeEffectiveAvgMinutes(todayEntries, todayDate, settings?.avg_consult_minutes ?? 8),
    [todayEntries, todayDate, settings?.avg_consult_minutes]
  );

  const expectedFinish = useMemo(() => {
    const activeCount = waitingEntries.length + (current ? 1 : 0);
    if (activeCount === 0) return null;
    return computeExpectedFinish(todayEntries, todayDate, effectiveAvg.minutes, new Date());
  }, [todayEntries, todayDate, effectiveAvg.minutes, waitingEntries.length, current]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filterList = (list: QueueEntry[]) => {
    if (!normalizedQuery) return list;
    return list.filter(
      (entry) =>
        String(entry.token_number).includes(normalizedQuery) ||
        entry.patient_name.toLowerCase().includes(normalizedQuery) ||
        (entry.mobile && entry.mobile.includes(normalizedQuery))
    );
  };

  const filteredWaiting = useMemo(() => filterList(waitingEntries), [waitingEntries, normalizedQuery]);
  const filteredCompleted = useMemo(() => filterList(completedEntries), [completedEntries, normalizedQuery]);
  const filteredSkippedNoshow = useMemo(() => filterList(skippedNoshowEntries), [skippedNoshowEntries, normalizedQuery]);

  const visibleList =
    tab === 'waiting'
      ? filteredWaiting
      : tab === 'completed'
        ? filteredCompleted
        : filteredSkippedNoshow;

  const nextWaiting = waitingEntries[0] ?? null;
  const queuePaused = Boolean(settings?.queue_paused);
  const bookingsOpen = Boolean(settings?.bookings_open);

  const handlePrimaryClick = async () => {
    if (offlineBlocked || actionBusy) return;
    if (nextWaiting && queuePaused) return;

    if (current && nextWaiting) {
      setConfirmState({ kind: 'call_next_with_current', current, next: nextWaiting });
      return;
    }

    if (current && !nextWaiting) {
      setConfirmState({ kind: 'mark_done', current });
      return;
    }

    if (!current && nextWaiting) {
      setActionBusy(true);
      try {
        setRevealedMobile(null);
        await callNext();
      } finally {
        setActionBusy(false);
      }
    }
  };

  const handleRowAction = (
    entry: QueueEntry,
    action: 'priority' | 'unpriority' | 'skip' | 'no_show' | 'requeue'
  ) => {
    if (offlineBlocked || actionBusy) return;
    if (action === 'skip') {
      setConfirmState({ kind: 'skip', entry });
      return;
    }
    if (action === 'no_show') {
      setConfirmState({ kind: 'no_show', entry });
      return;
    }
    setActionBusy(true);
    void performEntryAction(entry.id, action).finally(() => setActionBusy(false));
  };

  const executeConfirmed = async () => {
    if (!confirmState) return;
    setActionBusy(true);
    try {
      if (confirmState.kind === 'call_next_with_current' || confirmState.kind === 'mark_done') {
        setRevealedMobile(null);
        await callNext();
      } else if (confirmState.kind === 'skip') {
        if (current?.id === confirmState.entry.id) setRevealedMobile(null);
        await performEntryAction(confirmState.entry.id, 'skip');
      } else if (confirmState.kind === 'no_show') {
        if (current?.id === confirmState.entry.id) setRevealedMobile(null);
        await performEntryAction(confirmState.entry.id, 'no_show');
      } else if (confirmState.kind === 'reset_demo') {
        setRevealedMobile(null);
        resetDemo();
      }
      setConfirmState(null);
    } finally {
      setActionBusy(false);
    }
  };

  const primaryButtonState = (() => {
    if (nextWaiting && queuePaused) {
      return {
        label: `Call Next Paused (Doctor paused queue)`,
        disabled: true,
      };
    }
    if (current && nextWaiting) {
      return {
        label: `Complete #${current.token_number} & Call Next (Token #${nextWaiting.token_number})`,
        disabled: offlineBlocked || actionBusy,
      };
    }
    if (current && !nextWaiting) {
      return {
        label: `Mark Done (Token #${current.token_number})`,
        disabled: offlineBlocked || actionBusy,
      };
    }
    if (!current && nextWaiting) {
      return {
        label: `Call Next (Token #${nextWaiting.token_number})`,
        disabled: offlineBlocked || actionBusy,
      };
    }
    return {
      label: 'No patients waiting',
      disabled: true,
    };
  })();

  const confirmDialogConfig = (() => {
    if (!confirmState) return null;
    switch (confirmState.kind) {
      case 'call_next_with_current':
        return {
          title: `Complete Token #${confirmState.current.token_number} & Call Token #${confirmState.next.token_number}?`,
          description: `This marks Token #${confirmState.current.token_number} (${confirmState.current.patient_name}) as completed and calls Token #${confirmState.next.token_number} (${confirmState.next.patient_name}) into consultation.`,
          confirmLabel: 'Complete & Call Next',
          variant: 'primary' as const,
        };
      case 'mark_done':
        return {
          title: `Mark Token #${confirmState.current.token_number} done?`,
          description: `This completes the consultation for ${confirmState.current.patient_name}. There are no other waiting patients right now.`,
          confirmLabel: 'Mark Done',
          variant: 'primary' as const,
        };
      case 'skip':
        return {
          title: `Skip Token #${confirmState.entry.token_number}?`,
          description: `Mark ${confirmState.entry.patient_name} as skipped. You can re-queue them later to the end of the waiting line.`,
          confirmLabel: 'Skip Patient',
          variant: 'primary' as const,
        };
      case 'no_show':
        return {
          title: `Mark Token #${confirmState.entry.token_number} as No-show?`,
          description: `Mark ${confirmState.entry.patient_name} as did not arrive. This closes the token for today.`,
          confirmLabel: 'Mark No-show',
          variant: 'danger' as const,
        };
      case 'reset_demo':
        return {
          title: 'Reset Demo Queue?',
          description:
            'This restores Sunrise Family Clinic to the initial 8 sample patients and clears demo changes in this browser.',
          confirmLabel: 'Reset Demo',
          variant: 'danger' as const,
        };
    }
  })();

  const nowIso = new Date().toISOString();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5] pb-24 sm:pb-8">
      <Header isStaffPage />
      <OfflineBanner isOnline={isOnline} mode={mode} lang="en" />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-5">
        {loading && !clinic ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-600">Loading reception desk...</p>
          </div>
        ) : error && !clinic ? (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />
            <p className="mt-2 font-bold text-slate-900">Could not load reception data</p>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void retryLoad()}
              className="mt-4 min-h-[44px] rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Top controls bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  Reception Desk {clinic ? `· ${clinic.name}` : ''}
                </h1>
                <p className="text-xs text-slate-600">
                  Service order: Emergency priority first, then normal token order.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={offlineBlocked || actionBusy || !canToggleBookings}
                  title={
                    canToggleBookings
                      ? 'Pausing bookings stops new online tokens without pausing the active queue'
                      : 'Only reception or admin role can toggle bookings'
                  }
                  onClick={() =>
                    void updateSettings({ bookings_open: !bookingsOpen })
                  }
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors disabled:opacity-50 ${
                    bookingsOpen
                      ? 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100'
                      : 'border-amber-300 bg-amber-100 text-amber-950 hover:bg-amber-200'
                  }`}
                >
                  {bookingsOpen ? (
                    <>
                      <PauseCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Bookings: Open (Pause)</span>
                    </>
                  ) : (
                    <>
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Bookings: Paused (Resume)</span>
                    </>
                  )}
                </button>

                {mode === 'demo' && (
                  <button
                    type="button"
                    onClick={() => setConfirmState({ kind: 'reset_demo' })}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Reset Demo</span>
                  </button>
                )}
              </div>
            </div>

            {!clinicWhatsAppConfigured && (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-950"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
                <span>
                  <strong>Clinic WhatsApp not configured:</strong> Patient-to-clinic WhatsApp buttons
                  are disabled until a clinic WhatsApp number is set in{' '}
                  <a href="/doctor" className="font-bold underline">
                    Clinic Settings
                  </a>{' '}
                  or <code>VITE_CLINIC_WHATSAPP</code>.
                </span>
              </div>
            )}

            {queuePaused && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-medium text-amber-950"
              >
                <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
                <div>
                  <span className="font-bold">Consultation is paused by the doctor.</span>{' '}
                  Calling the next waiting patient is disabled until the doctor resumes.
                  {settings?.delay_notice ? ` Notice: "${settings.delay_notice}"` : ''}
                </div>
              </div>
            )}

            {/* Top stats */}
            <section aria-label="Today's queue statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-600">Waiting</p>
                <p className="mt-1 text-2xl font-extrabold text-teal-800">{waitingEntries.length}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-600">In Consultation</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {current ? `#${current.token_number}` : 'None'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-600">Completed Today</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {completedEntries.length}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-600">Skipped / No-show</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-800">
                  {skippedNoshowEntries.filter((e) => e.status !== 'cancelled').length}
                </p>
              </div>
              <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:col-span-1">
                <p className="text-xs font-medium text-slate-600">Expected Finish</p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {expectedFinish ? formatKolkataTime(expectedFinish) : 'Done'}
                </p>
                {queuePaused && expectedFinish && (
                  <p className="text-[11px] font-medium text-amber-800">excl. pause duration</p>
                )}
              </div>
            </section>

            {/* Current patient + primary CTA */}
            <section
              aria-label="Current consultation"
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                {current ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                        <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>In Consultation</span>
                      </span>
                      <span className="text-xl font-extrabold text-slate-900">
                        Token #{current.token_number}
                      </span>
                      <span className="text-lg font-bold text-slate-800">
                        {current.patient_name}
                      </span>
                      {current.is_priority && <PriorityBadge />}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 sm:text-sm">
                      <span>{copy.visitType[current.visit_type]}</span>
                      <span>·</span>
                      <span>{current.source === 'online' ? 'Online' : 'Walk-in'}</span>
                      <span>·</span>
                      <span>Booked {formatKolkataTime(current.booked_at)}</span>
                      <span>·</span>
                      <span>
                        Waited{' '}
                        {formatDurationMinutes(
                          minutesBetween(
                            current.booked_at,
                            current.consultation_started_at ?? nowIso
                          )
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs sm:text-sm">
                      <span className="font-medium text-slate-700">
                        Mobile:{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {current.mobile
                            ? revealedMobile?.entryId === current.id
                              ? revealedMobile.mobile ?? current.mobile
                              : maskMobile(current.mobile)
                            : 'No mobile'}
                        </span>
                      </span>
                      {current.mobile && canRevealMobile && (
                        <button
                          type="button"
                          disabled={revealBusy}
                          onClick={() => {
                            if (revealedMobile?.entryId === current.id) {
                              setRevealedMobile(null);
                              return;
                            }
                            setRevealBusy(true);
                            void revealMobileWithAudit(current.id)
                              .then((res) => {
                                if (res.ok) {
                                  setRevealedMobile({
                                    entryId: current.id,
                                    mobile: res.mobile ?? current.mobile,
                                  });
                                }
                              })
                              .finally(() => setRevealBusy(false));
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {revealedMobile?.entryId === current.id ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{revealBusy ? 'Logging...' : 'Reveal'}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-bold text-slate-900">No patient in consultation</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {nextWaiting
                        ? `Next in service order: Token #${nextWaiting.token_number} (${nextWaiting.patient_name})`
                        : 'Queue is currently empty.'}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={primaryButtonState.disabled}
                    onClick={() => void handlePrimaryClick()}
                    className="hidden min-h-[48px] items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:inline-flex"
                  >
                    {primaryButtonState.label}
                  </button>

                  {current && (
                    <>
                      <button
                        type="button"
                        disabled={offlineBlocked || actionBusy}
                        onClick={() => setConfirmState({ kind: 'skip', entry: current })}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <SkipForward className="h-4 w-4" aria-hidden="true" />
                        <span>Skip Current</span>
                      </button>
                      <button
                        type="button"
                        disabled={offlineBlocked || actionBusy}
                        onClick={() => setConfirmState({ kind: 'no_show', entry: current })}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                      >
                        <UserX className="h-4 w-4" aria-hidden="true" />
                        <span>No-show</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* Walk-in form */}
            <WalkInForm disabled={offlineBlocked || actionBusy} onAddWalkIn={addWalkInToken} />

            {/* Queue filter tabs & search */}
            <section aria-label="Queue list" className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div role="tablist" aria-label="Queue status tabs" className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'waiting'}
                    onClick={() => setTab('waiting')}
                    className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold transition-colors ${
                      tab === 'waiting'
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Waiting ({normalizedQuery ? `${filteredWaiting.length}/${waitingEntries.length}` : waitingEntries.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'completed'}
                    onClick={() => setTab('completed')}
                    className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold transition-colors ${
                      tab === 'completed'
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Completed ({normalizedQuery ? `${filteredCompleted.length}/${completedEntries.length}` : completedEntries.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'skipped_noshow'}
                    onClick={() => setTab('skipped_noshow')}
                    className={`min-h-[42px] rounded-xl px-4 text-sm font-semibold transition-colors ${
                      tab === 'skipped_noshow'
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Skipped & No-show ({normalizedQuery ? `${filteredSkippedNoshow.length}/${skippedNoshowEntries.length}` : skippedNoshowEntries.length})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search by token, name, or mobile"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search token, name, mobile"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <QueueList
                entries={visibleList}
                tab={tab}
                clinicName={clinic?.name ?? 'Clinic'}
                hasInConsultation={Boolean(current)}
                effectiveAvgMinutes={effectiveAvg.minutes}
                disabledActions={offlineBlocked || actionBusy}
                onAction={handleRowAction}
              />
            </section>
          </>
        )}
      </main>

      {/* Sticky mobile primary action */}
      <div className="no-print fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-sm sm:hidden">
        <button
          type="button"
          disabled={primaryButtonState.disabled}
          onClick={() => void handlePrimaryClick()}
          className="min-h-[48px] w-full rounded-xl bg-teal-700 px-4 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
        >
          {primaryButtonState.label}
        </button>
      </div>

      {confirmDialogConfig && (
        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmDialogConfig.title}
          description={confirmDialogConfig.description}
          confirmLabel={confirmDialogConfig.confirmLabel}
          variant={confirmDialogConfig.variant}
          busy={actionBusy}
          onConfirm={() => void executeConfirmed()}
          onCancel={() => setConfirmState(null)}
        />
      )}

      <Footer />
    </div>
  );
}
