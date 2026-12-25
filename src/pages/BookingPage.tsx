import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  ExternalLink,
  HelpCircle,
  Info,
  MapPin,
  PauseCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { OfflineBanner } from '../components/OfflineBanner';
import { ClinicStatusBadge } from '../components/StatusBadge';
import { getPatientCopy } from '../lib/i18n';
import { validateBookingInput } from '../lib/queueLogic';
import { formatKolkataTime } from '../lib/timeUtils';
import { usePageMeta } from '../lib/usePageMeta';
import type { VisitType } from '../types';

const VISIT_TYPES: VisitType[] = ['first_visit', 'follow_up', 'report_review', 'other'];

export function BookingPage() {
  const {
    mode,
    lang,
    isOnline,
    loading,
    error,
    lastUpdatedAt,
    realtimeStatus,
    retryLoad,
    refreshPublicSummary,
    publicSummary,
    bookOnlineToken,
    notify,
  } = useQueue();
  const copy = getPatientCopy(lang);
  const navigate = useNavigate();

  usePageMeta(`${copy.brandName} — ${copy.bookYourToken}`, lang);

  const [patientName, setPatientName] = useState('');
  const [mobile, setMobile] = useState('');
  const [visitType, setVisitType] = useState<VisitType>('first_visit');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    patientName?: string;
    mobile?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<{
    entryId: string;
    tokenNumber: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const submittingRef = useRef(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const ok = await refreshPublicSummary();
      notify(ok ? copy.refreshSuccessToast : copy.refreshFailedToast, ok ? 'success' : 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    setDuplicateInfo(null);

    const validation = validateBookingInput({
      patientName,
      mobile,
      visitType,
      mobileRequired: true,
    });

    if (!validation.valid) {
      const nextErrors: { patientName?: string; mobile?: string } = {};
      if (validation.errors.patientName === 'required') nextErrors.patientName = copy.errors.nameRequired;
      if (validation.errors.patientName === 'too_short') nextErrors.patientName = copy.errors.nameTooShort;
      if (validation.errors.patientName === 'too_long') nextErrors.patientName = copy.errors.nameTooLong;
      if (validation.errors.mobile === 'required') nextErrors.mobile = copy.errors.mobileRequired;
      if (validation.errors.mobile === 'invalid') nextErrors.mobile = copy.errors.mobileInvalid;
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const res = await bookOnlineToken({
        patientName: validation.normalized.patientName,
        mobile: validation.normalized.mobile!,
        visitType: validation.normalized.visitType,
        whatsappOptIn,
      });

      if (!res.ok) {
        setFormError(res.error);
        return;
      }

      if (res.status === 'duplicate') {
        setDuplicateInfo({
          entryId: res.entryId,
          tokenNumber: res.tokenNumber,
        });
        return;
      }

      navigate(`/track/${res.entryId}`, { state: { newlyBooked: true } });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const clinic = publicSummary?.clinic ?? null;
  const settings = publicSummary?.settings ?? null;
  const clinicStatus = publicSummary?.clinic_status ?? 'open';
  const sessionInfo = publicSummary?.session_info;

  const isClosed = clinicStatus === 'closed';
  const bookingsBlocked = Boolean(isClosed || (settings && !settings.bookings_open));
  const offlineBlocked = mode === 'supabase' && !isOnline;

  const waitText = (() => {
    if (!publicSummary) return '—';
    if (isClosed) return copy.clinicStatus.closed;
    if (settings?.queue_paused) return copy.queuePausedShort;
    if (publicSummary.next_wait_range.is_next) return copy.youAreNext;
    return `${publicSummary.next_wait_range.low}–${publicSummary.next_wait_range.high} ${copy.minutesUnit}`;
  })();

  const displayedTimings =
    mode === 'demo' && lang === 'hi' ? copy.demoTimingsValue : clinic?.timings ?? '';

  const nextSessionLabel =
    lang === 'hi'
      ? sessionInfo?.next_session_label_hi ?? ''
      : sessionInfo?.next_session_label_en ?? '';

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header />
      <OfflineBanner isOnline={isOnline} mode={mode} lang={lang} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-5 sm:py-8">
        {loading && !publicSummary ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-600">{copy.loadingText}</p>
          </div>
        ) : error && !publicSummary ? (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />
            <p className="mt-3 text-base font-semibold text-slate-900">{copy.errorLoadingClinic}</p>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void retryLoad()}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{copy.retryBtn}</span>
            </button>
          </div>
        ) : clinic && settings && publicSummary ? (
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
                  onClick={() => void handleRefresh()}
                  className="shrink-0 font-bold text-teal-800 underline"
                >
                  {copy.refreshNow}
                </button>
              </div>
            )}

            {/* Clinic header card */}
            <section
              aria-label={copy.clinicSummaryAria}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{clinic.name}</h1>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                    <Stethoscope className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                    <span>
                      {clinic.doctor_name} · {clinic.speciality}
                    </span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 sm:text-sm">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      <span>{clinic.area}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      <span>
                        {copy.timingsLabel}: {displayedTimings}
                      </span>
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <ClinicStatusBadge status={clinicStatus} lang={lang} />
                  {clinicStatus === 'queue_paused' && !settings.bookings_open && (
                    <ClinicStatusBadge status="bookings_paused" lang={lang} />
                  )}
                </div>
              </div>

              {/* Live summary strip */}
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-[#FAF8F5] p-3 text-center sm:gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-600 sm:text-xs">
                    {copy.currentToken}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 sm:text-xl">
                    {publicSummary.current_token !== null
                      ? `#${publicSummary.current_token}`
                      : copy.noCurrentToken}
                  </p>
                </div>
                <div className="border-x border-slate-200 px-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-600 sm:text-xs">
                    {copy.patientsWaiting}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 sm:text-xl">
                    {publicSummary.waiting_count}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-600 sm:text-xs">
                    {copy.estimatedWaitNow}
                  </p>
                  <p className="mt-0.5 text-base font-bold text-teal-800 sm:text-lg">{waitText}</p>
                </div>
              </div>

              {/* Credibility strip: estimate basis + last updated + refresh */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="space-y-0.5">
                  <p>{copy.estimateBasisText(publicSummary.effective_avg_minutes)}</p>
                  <p className="font-medium text-slate-700">
                    {copy.lastUpdatedLabel(formatKolkataTime(lastUpdatedAt))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={refreshing}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{refreshing ? copy.refreshing : copy.refreshNow}</span>
                </button>
              </div>

              {settings.delay_notice && (
                <div
                  role="note"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">{copy.delayNoticeTitle}</p>
                    <p className="mt-0.5">{settings.delay_notice}</p>
                  </div>
                </div>
              )}
            </section>

            {/* Booking form card */}
            <section
              aria-labelledby="booking-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="booking-heading" className="text-lg font-bold text-slate-900">
                  {copy.bookYourToken}
                </h2>
                <p className="text-xs font-medium text-teal-800">{copy.tagline}</p>
              </div>

              {bookingsBlocked && (
                <div
                  role="status"
                  className="mt-4 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                >
                  <div className="flex items-start gap-3">
                    <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
                    <div>
                      <p className="font-bold">
                        {isClosed ? copy.clinicClosedTitle : copy.bookingsPausedTitle}
                      </p>
                      <p className="mt-1 leading-relaxed">
                        {isClosed
                          ? settings.session_override === 'force_closed'
                            ? `${copy.forceClosedDesc} ${displayedTimings}`
                            : copy.outsideSessionDesc(nextSessionLabel)
                          : copy.bookingsPausedDesc}
                      </p>
                      {isClosed && nextSessionLabel && (
                        <p className="mt-1.5 font-semibold text-amber-900">
                          {copy.nextSessionPrefix} {nextSessionLabel}
                        </p>
                      )}
                    </div>
                  </div>
                  {mode === 'demo' && isClosed && (
                    <p className="border-t border-amber-200 pt-2 text-xs text-amber-900">
                      {copy.demoOutsideSessionTip}{' '}
                      <Link to="/doctor" className="font-bold underline">
                        {copy.doctorLink}
                      </Link>
                    </p>
                  )}
                </div>
              )}

              {duplicateInfo && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-teal-300 bg-teal-50 p-4 text-sm text-teal-950"
                >
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-5 w-5 shrink-0 text-teal-800" aria-hidden="true" />
                    <div className="flex-1">
                      <p className="font-bold">{copy.duplicateTitle}</p>
                      <p className="mt-1">{copy.duplicateDesc(duplicateInfo.tokenNumber)}</p>
                      <Link
                        to={`/track/${duplicateInfo.entryId}`}
                        className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                      >
                        <span>{copy.openExistingTracking}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="patient-name"
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {copy.patientNameLabel}
                  </label>
                  <input
                    id="patient-name"
                    name="patientName"
                    type="text"
                    autoComplete="name"
                    maxLength={60}
                    disabled={bookingsBlocked || submitting}
                    value={patientName}
                    onChange={(e) => {
                      setPatientName(e.target.value);
                      if (fieldErrors.patientName) {
                        setFieldErrors((prev) => ({ ...prev, patientName: undefined }));
                      }
                    }}
                    placeholder={copy.patientNamePlaceholder}
                    aria-invalid={Boolean(fieldErrors.patientName)}
                    aria-describedby={fieldErrors.patientName ? 'name-error' : undefined}
                    className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {fieldErrors.patientName && (
                    <p id="name-error" className="mt-1 text-xs font-medium text-red-700">
                      {fieldErrors.patientName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="patient-mobile"
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {copy.mobileLabel}
                  </label>
                  <input
                    id="patient-mobile"
                    name="mobile"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    disabled={bookingsBlocked || submitting}
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value);
                      if (fieldErrors.mobile) {
                        setFieldErrors((prev) => ({ ...prev, mobile: undefined }));
                      }
                    }}
                    placeholder={copy.mobilePlaceholder}
                    aria-invalid={Boolean(fieldErrors.mobile)}
                    aria-describedby={fieldErrors.mobile ? 'mobile-error' : 'mobile-hint'}
                    className="mt-1.5 w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {fieldErrors.mobile ? (
                    <p id="mobile-error" className="mt-1 text-xs font-medium text-red-700">
                      {fieldErrors.mobile}
                    </p>
                  ) : (
                    <p id="mobile-hint" className="mt-1 text-xs text-slate-600">
                      {copy.mobileHint}
                    </p>
                  )}
                </div>

                <fieldset disabled={bookingsBlocked || submitting}>
                  <legend className="text-sm font-semibold text-slate-800">
                    {copy.visitTypeLabel}
                  </legend>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {VISIT_TYPES.map((vt) => {
                      const selected = visitType === vt;
                      return (
                        <label
                          key={vt}
                          className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-semibold transition-colors ${
                            selected
                              ? 'border-teal-700 bg-teal-50 text-teal-900'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          } ${bookingsBlocked ? 'cursor-not-allowed opacity-60' : ''}`}
                        >
                          <input
                            type="radio"
                            name="visitType"
                            value={vt}
                            checked={selected}
                            onChange={() => setVisitType(vt)}
                            className="sr-only"
                          />
                          <span>{copy.visitType[vt]}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-[#FAF8F5] p-3 text-xs leading-relaxed text-slate-800">
                  <input
                    type="checkbox"
                    disabled={bookingsBlocked || submitting}
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"
                  />
                  <span>
                    <span className="block font-semibold">{copy.whatsappOptInLabel}</span>
                    <span className="mt-0.5 block text-slate-600">{copy.whatsappOptInHint}</span>
                  </span>
                </label>

                <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-[#FAF8F5] p-3 text-xs leading-relaxed text-slate-700">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <span>{copy.privacyConsent}</span>
                </div>

                <button
                  type="submit"
                  disabled={bookingsBlocked || submitting || offlineBlocked}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                >
                  <span>{submitting ? copy.submitting : copy.submitBooking}</span>
                  {!submitting && <ArrowRight className="h-4.5 w-4.5" aria-hidden="true" />}
                </button>
              </form>
            </section>

            {/* Trust, contact & emergency disclaimer card */}
            <section
              aria-label={copy.clinicDetailsTitle}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <h2 className="text-base font-bold text-slate-900">{copy.clinicDetailsTitle}</h2>

              <dl className="mt-3 space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {copy.addressLabel}
                  </dt>
                  <dd className="mt-0.5 text-slate-800">
                    {clinic.full_address || `${clinic.area}`}
                    {clinic.maps_url && (
                      <a
                        href={clinic.maps_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{copy.directionsBtn}</span>
                      </a>
                    )}
                  </dd>
                </div>

                {clinic.clinic_phone && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {copy.phoneLabel}
                    </dt>
                    <dd className="mt-0.5">
                      <a
                        href={`tel:${clinic.clinic_phone}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-teal-800 hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{clinic.clinic_phone}</span>
                      </a>
                    </dd>
                  </div>
                )}

                {clinic.doctor_credentials && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {copy.credentialsLabel}
                    </dt>
                    <dd className="mt-0.5 text-slate-800">{clinic.doctor_credentials}</dd>
                  </div>
                )}

                {clinic.consultation_fee_note && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {copy.feeNoteLabel}
                    </dt>
                    <dd className="mt-0.5 text-slate-800">{clinic.consultation_fee_note}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-900">
                <p className="font-bold">{copy.emergencyTitle}</p>
                <p className="mt-0.5">{clinic.emergency_disclaimer}</p>
              </div>
            </section>

            {/* FAQ */}
            <section
              aria-label={copy.faqTitle}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4.5 w-4.5 text-teal-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">{copy.faqTitle}</h2>
              </div>

              <div className="mt-3 divide-y divide-slate-200">
                {copy.faqs.map((item) => (
                  <details key={item.q} className="py-2.5 text-sm">
                    <summary className="cursor-pointer font-semibold text-slate-900">
                      {item.q}
                    </summary>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{item.a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        ) : null}
      </main>

      <Footer />
    </div>
  );
}
