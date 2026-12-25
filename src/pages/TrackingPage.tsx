import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Clock,
  MessageCircle,
  PauseCircle,
  RefreshCw,
  SearchX,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { OfflineBanner } from '../components/OfflineBanner';
import { ClinicStatusBadge, EntryStatusBadge, PriorityBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { getPatientCopy } from '../lib/i18n';
import { formatKolkataDate, formatKolkataTime } from '../lib/timeUtils';
import { buildClinicWhatsAppUrl, buildRequeueRequestWhatsAppUrl } from '../lib/whatsapp';
import { getConfiguredClinicWhatsApp } from '../lib/supabaseClient';
import { usePageMeta } from '../lib/usePageMeta';
import type { TrackingView } from '../types';

export function TrackingPage() {
  const { trackingId = '' } = useParams<{ trackingId: string }>();
  const location = useLocation();
  const {
    mode,
    lang,
    isOnline,
    fetchTracking,
    subscribeTrackingUpdates,
    cancelMyToken,
    notify,
  } = useQueue();
  const copy = getPatientCopy(lang);
  const envClinicPhone = getConfiguredClinicWhatsApp();

  const [tracking, setTracking] = useState<TrackingView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(() => new Date().toISOString());
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'reconnecting' | 'stale'>('connected');
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const prevStatusRef = useRef<string | null>(null);
  const newlyBooked = Boolean((location.state as { newlyBooked?: boolean } | null)?.newlyBooked);

  const loadTracking = useCallback(
    async (isManual = false) => {
      if (!trackingId) {
        setTracking(null);
        setLoading(false);
        return;
      }
      if (isManual) setRefreshing(true);
      setError(null);
      try {
        const result = await fetchTracking(trackingId);
        setTracking(result);
        setLastUpdatedAt(new Date().toISOString());
        if (result && prevStatusRef.current === 'waiting' && result.entry.status === 'in_consultation') {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([200, 100, 200]);
          }
        }
        prevStatusRef.current = result?.entry.status ?? null;
        if (isManual) {
          notify(copy.refreshSuccessToast, 'success');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : copy.errorLoadingClinic;
        setError(message);
        if (isManual) {
          notify(copy.refreshFailedToast, 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      trackingId,
      fetchTracking,
      notify,
      copy.errorLoadingClinic,
      copy.refreshSuccessToast,
      copy.refreshFailedToast,
    ]
  );

  useEffect(() => {
    setLoading(true);
    void loadTracking(false);
  }, [loadTracking]);

  useEffect(() => {
    return subscribeTrackingUpdates(
      () => {
        void loadTracking(false);
      },
      (status) => {
        setRealtimeStatus(status);
      }
    );
  }, [subscribeTrackingUpdates, loadTracking]);

  const tokenTitle = tracking
    ? `Token #${tracking.entry.token_number} — ${copy.brandName}`
    : `${copy.brandName}`;
  usePageMeta(tokenTitle, lang);

  const handleConfirmCancel = async () => {
    if (!tracking) return;
    setCancelling(true);
    try {
      const res = await cancelMyToken(tracking.entry.id);
      if (res.ok) {
        setCancelDialogOpen(false);
        await loadTracking(false);
      }
    } finally {
      setCancelling(false);
    }
  };

  const offlineBlocked = mode === 'supabase' && !isOnline;
  const effectiveClinicWhatsApp =
    tracking?.clinic.clinic_whatsapp?.trim() || envClinicPhone;
  const activeStatusLabel = tracking
    ? copy.entryStatusLabel[
        tracking.entry.status === 'waiting' && tracking.patients_ahead === 0
          ? 'you_are_next'
          : tracking.entry.status
      ]
    : '';
  const clinicWhatsAppUrl = tracking
    ? buildClinicWhatsAppUrl({
        clinicPhone: effectiveClinicWhatsApp,
        clinicName: tracking.clinic.name,
        tokenNumber: tracking.entry.token_number,
        statusLabel: activeStatusLabel,
      })
    : null;
  const requeueWhatsAppUrl = tracking
    ? buildRequeueRequestWhatsAppUrl({
        clinicPhone: effectiveClinicWhatsApp,
        clinicName: tracking.clinic.name,
        tokenNumber: tracking.entry.token_number,
      })
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header />
      <OfflineBanner isOnline={isOnline} mode={mode} lang={lang} />

      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-5 sm:py-8">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-600">{copy.loadingText}</p>
          </div>
        ) : error && !tracking ? (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />
            <p className="mt-3 text-base font-semibold text-slate-900">{copy.errorLoadingClinic}</p>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void loadTracking(true)}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{copy.retryBtn}</span>
            </button>
          </div>
        ) : !tracking ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
            <SearchX className="mx-auto h-10 w-10 text-slate-500" aria-hidden="true" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">{copy.notFoundTitle}</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{copy.notFoundDesc}</p>
            <Link
              to="/"
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{copy.backToBookingBtn}</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {mode === 'supabase' && realtimeStatus !== 'connected' && (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
              >
                <span>
                  {realtimeStatus === 'stale'
                    ? copy.staleDataWarning(formatKolkataTime(lastUpdatedAt))
                    : copy.reconnectingWarning}
                </span>
                <button
                  type="button"
                  onClick={() => void loadTracking(true)}
                  className="shrink-0 font-bold text-teal-800 underline"
                >
                  {copy.refreshNow}
                </button>
              </div>
            )}

            {newlyBooked && tracking.entry.status === 'waiting' && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-teal-300 bg-teal-50 p-3.5 text-sm font-medium text-teal-950"
              >
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-700" aria-hidden="true" />
                <span>{copy.bookingConfirmed}</span>
              </div>
            )}

            {/* Called-turn alert banner */}
            {tracking.entry.status === 'in_consultation' && !tracking.is_previous_day && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-4 text-emerald-950 shadow-sm"
              >
                <BellRing className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
                <div>
                  <p className="text-base font-extrabold">
                    {copy.calledTurnAlertTitle(tracking.entry.token_number)}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">{copy.calledTurnAlertBody}</p>
                </div>
              </div>
            )}

            {/* Clinic & live status header */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div>
                <p className="text-sm font-bold text-slate-900">{tracking.clinic.name}</p>
                <p className="flex items-center gap-1 text-xs text-slate-600">
                  <Stethoscope className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  <span>{tracking.clinic.doctor_name}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ClinicStatusBadge status={tracking.clinic_status} lang={lang} />
                <button
                  type="button"
                  onClick={() => void loadTracking(true)}
                  disabled={refreshing}
                  aria-label={copy.refreshNow}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{refreshing ? copy.refreshing : copy.refreshNow}</span>
                </button>
              </div>
            </div>

            {/* Doctor Delay / Pause Notice */}
            {tracking.settings.delay_notice && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
                <div>
                  <p className="font-bold">{copy.delayNoticeTitle}</p>
                  <p className="mt-0.5 leading-relaxed">{tracking.settings.delay_notice}</p>
                </div>
              </div>
            )}

            {/* Previous-day token notice */}
            {tracking.is_previous_day ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                <Clock className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
                <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {copy.yourToken} #{tracking.entry.token_number}
                </p>
                <h1 className="mt-1 text-xl font-bold text-slate-900">
                  {copy.previousDayTitle(formatKolkataDate(tracking.entry.clinic_date))}
                </h1>
                <div className="mt-3 flex justify-center">
                  <EntryStatusBadge status={tracking.entry.status} lang={lang} />
                </div>
                <p className="mt-3 text-sm text-slate-600">{copy.previousDayDesc}</p>
                <Link
                  to="/"
                  className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  {copy.bookForTodayBtn}
                </Link>
              </section>
            ) : (
              <>
                {/* Main Token Card */}
                <section
                  aria-label={copy.tokenStatusAria}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {copy.yourToken}
                      </p>
                      <div className="mt-1 flex items-baseline gap-3">
                        <span className="text-5xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
                          #{tracking.entry.token_number}
                        </span>
                        <div>
                          <p className="text-lg font-bold text-slate-900">
                            {tracking.entry.first_name}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500">
                            {copy.firstNamePrivacyLabel}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-slate-600">
                            {copy.visitType[tracking.entry.visit_type]}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <EntryStatusBadge
                        status={tracking.entry.status}
                        isNext={
                          tracking.entry.status === 'waiting' && tracking.patients_ahead === 0
                        }
                        lang={lang}
                      />
                      {tracking.entry.is_priority && tracking.entry.status === 'waiting' && (
                        <PriorityBadge label={copy.priorityBadge} />
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-sm font-medium text-slate-700">
                    {
                      copy.entryStatusMeaning[
                        tracking.entry.status === 'waiting' && tracking.patients_ahead === 0
                          ? 'you_are_next'
                          : tracking.entry.status
                      ]
                    }
                  </p>

                  {/* Active Waiting / In Consultation Metrics */}
                  {(tracking.entry.status === 'waiting' ||
                    tracking.entry.status === 'in_consultation') && (
                    <div className="mt-5 space-y-3">
                      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-[#FAF8F5] p-3.5">
                        <div>
                          <p className="text-xs font-medium text-slate-600">{copy.currentToken}</p>
                          <p className="mt-0.5 text-xl font-bold text-slate-900">
                            {tracking.current_token !== null
                              ? `#${tracking.current_token}`
                              : copy.noCurrentToken}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-medium text-slate-600">{copy.patientsAhead}</p>
                          <p className="mt-0.5 text-xl font-bold text-teal-800">
                            {tracking.patients_ahead ?? 0}
                          </p>
                        </div>
                      </div>

                      {tracking.entry.status === 'waiting' && (
                        tracking.settings.queue_paused ? (
                          <div
                            role="status"
                            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-medium text-amber-950"
                          >
                            <PauseCircle
                              className="mt-0.5 h-5 w-5 shrink-0 text-amber-800"
                              aria-hidden="true"
                            />
                            <span>{copy.pausedTrackingEstimate}</span>
                          </div>
                        ) : (
                          tracking.wait_range &&
                          tracking.estimated_turn_at &&
                          tracking.arrival_guidance && (
                            <div className="space-y-2.5">
                              <div className="grid grid-cols-2 gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
                                <div>
                                  <p className="text-xs font-medium text-teal-900">
                                    {copy.estimatedWait}
                                  </p>
                                  <p className="mt-0.5 text-lg font-bold text-teal-950">
                                    {tracking.wait_range.is_next
                                      ? copy.youAreNext
                                      : `${tracking.wait_range.low}–${tracking.wait_range.high} ${copy.minutesUnit}`}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-xs font-medium text-teal-900">
                                    {copy.estimatedTurnTime}
                                  </p>
                                  <p className="mt-0.5 text-lg font-bold text-teal-950">
                                    {copy.aroundTime(formatKolkataTime(tracking.estimated_turn_at))}
                                  </p>
                                </div>
                              </div>

                              <p className="text-xs text-slate-600">
                                {copy.estimateBasisText(tracking.effective_avg_minutes)}
                              </p>

                              <div
                                className={`rounded-xl border p-3.5 text-sm font-semibold ${
                                  tracking.arrival_guidance.is_close ||
                                  tracking.patients_ahead === 0
                                    ? 'border-teal-700 bg-teal-700 text-white'
                                    : 'border-slate-200 bg-white text-slate-800'
                                }`}
                              >
                                {tracking.patients_ahead === 0
                                  ? copy.arrivalNow
                                  : tracking.arrival_guidance.is_close
                                    ? copy.arrivalClose(
                                        formatKolkataTime(tracking.arrival_guidance.reach_by)
                                      )
                                    : copy.arrivalFar(
                                        formatKolkataTime(tracking.arrival_guidance.reach_by)
                                      )}
                              </div>
                            </div>
                          )
                        )
                      )}
                    </div>
                  )}

                  {/* Skipped guidance */}
                  {tracking.entry.status === 'skipped' && (
                    <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                      <p className="font-bold">{copy.skippedTitle}</p>
                      <p className="mt-1 leading-relaxed">{copy.skippedGuidance}</p>
                      {requeueWhatsAppUrl && (
                        <a
                          href={requeueWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" />
                          <span>{copy.whatsappRequeueBtn}</span>
                        </a>
                      )}
                    </div>
                  )}

                  {/* Terminal state action */}
                  {(tracking.entry.status === 'completed' ||
                    tracking.entry.status === 'no_show' ||
                    tracking.entry.status === 'cancelled') && (
                    <div className="mt-5">
                      <Link
                        to="/"
                        className="inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white hover:bg-teal-800"
                      >
                        {copy.bookAgainBtn}
                      </Link>
                    </div>
                  )}

                  {/* Live status + Last updated */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    {(tracking.entry.status === 'waiting' ||
                      tracking.entry.status === 'in_consultation') && (
                      <p className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2 w-2 rounded-full bg-emerald-600"
                          aria-hidden="true"
                        />
                        <span>{copy.liveUpdatesActive}</span>
                      </p>
                    )}
                    <p className="font-medium">
                      {copy.lastUpdatedLabel(formatKolkataTime(lastUpdatedAt))}
                    </p>
                  </div>
                </section>

                {/* Delivery / Notification status card */}
                <section
                  aria-label={copy.deliveryStatusTitle}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                >
                  <h2 className="text-sm font-bold text-slate-900">{copy.deliveryStatusTitle}</h2>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700">
                    <li>
                      • {copy.deliveryBooked(formatKolkataTime(tracking.entry.booked_at))}
                    </li>
                    <li>
                      •{' '}
                      {copy.deliveryCalled(
                        tracking.entry.consultation_started_at
                          ? formatKolkataTime(tracking.entry.consultation_started_at)
                          : null
                      )}
                    </li>
                    <li>
                      •{' '}
                      {copy.deliveryCompleted(
                        tracking.entry.consultation_ended_at
                          ? formatKolkataTime(tracking.entry.consultation_ended_at)
                          : null
                      )}
                    </li>
                    <li className="font-medium text-teal-900">
                      •{' '}
                      {tracking.entry.whatsapp_opt_in
                        ? copy.deliveryOptInYes
                        : copy.deliveryOptInNo}
                    </li>
                  </ul>
                  <p className="mt-2.5 rounded-xl bg-[#FAF8F5] p-2.5 text-xs leading-relaxed text-slate-600">
                    {copy.deliveryFallbackNote}
                  </p>
                </section>

                {/* WhatsApp + Cancel actions */}
                {(tracking.entry.status === 'waiting' ||
                  tracking.entry.status === 'in_consultation' ||
                  tracking.entry.status === 'skipped') && (
                  <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    {clinicWhatsAppUrl ? (
                      <>
                        <a
                          href={clinicWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50"
                        >
                          <MessageCircle className="h-4.5 w-4.5" aria-hidden="true" />
                          <span>{copy.whatsappClinicBtn}</span>
                        </a>
                        <p className="mt-2 text-center text-xs text-slate-600">
                          {copy.whatsappHonestHint}
                        </p>
                      </>
                    ) : (
                      <p className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3 text-center text-xs text-slate-600">
                        {copy.whatsappUnavailableNote}
                      </p>
                    )}

                    {tracking.entry.status === 'waiting' && (
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          disabled={offlineBlocked || cancelling}
                          onClick={() => setCancelDialogOpen(true)}
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>{copy.cancelTokenBtn}</span>
                        </button>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={cancelDialogOpen}
        title={copy.cancelConfirmTitle}
        description={copy.cancelConfirmBody}
        confirmLabel={copy.confirmYesCancel}
        cancelLabel={copy.keepToken}
        variant="danger"
        busy={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setCancelDialogOpen(false)}
      />

      <Footer />
    </div>
  );
}
