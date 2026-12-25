import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  Clock,
  Download,
  Info,
  MessageCircle,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { OfflineBanner } from '../components/OfflineBanner';
import { buildDoctorSummary, deriveClinicStatus } from '../lib/queueLogic';
import { addMinutes, formatKolkataTime, getClinicSessionInfo, getKolkataDateString } from '../lib/timeUtils';
import { getConfiguredClinicWhatsApp } from '../lib/supabaseClient';
import { usePageMeta } from '../lib/usePageMeta';
import type { SessionOverride } from '../types';

const DELAY_PRESETS: { en: string; hi: string }[] = [
  {
    en: 'Doctor delayed by 15 minutes',
    hi: 'डॉक्टर 15 मिनट की देरी से आएंगे',
  },
  {
    en: 'Emergency case — queue delayed',
    hi: 'आपातकालीन केस के कारण कतार में देरी है',
  },
  {
    en: 'Queue will resume shortly',
    hi: 'कतार जल्द ही फिर शुरू होगी',
  },
];

const BREAK_DURATIONS = [15, 30, 45];

export function DoctorPage() {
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
    updateSettings,
    updateClinicProfile,
  } = useQueue();

  usePageMeta('Doctor Controls — NoWait Clinic', 'en');

  const [avgMinutes, setAvgMinutes] = useState<number>(settings?.avg_consult_minutes ?? 8);
  const [noticeText, setNoticeText] = useState<string>(settings?.delay_notice ?? '');
  const [saving, setSaving] = useState(false);

  // Editable Clinic Contact & Trust fields
  const [fullAddress, setFullAddress] = useState(clinic?.full_address ?? '');
  const [mapsUrl, setMapsUrl] = useState(clinic?.maps_url ?? '');
  const [clinicPhone, setClinicPhone] = useState(clinic?.clinic_phone ?? '');
  const [clinicWhatsapp, setClinicWhatsapp] = useState(clinic?.clinic_whatsapp ?? '');
  const [doctorCredentials, setDoctorCredentials] = useState(clinic?.doctor_credentials ?? '');
  const [feeNote, setFeeNote] = useState(clinic?.consultation_fee_note ?? '');

  useEffect(() => {
    if (settings) {
      setAvgMinutes(settings.avg_consult_minutes);
      setNoticeText(settings.delay_notice);
    }
  }, [settings]);

  useEffect(() => {
    if (clinic) {
      setFullAddress(clinic.full_address ?? '');
      setMapsUrl(clinic.maps_url ?? '');
      setClinicPhone(clinic.clinic_phone ?? '');
      setClinicWhatsapp(clinic.clinic_whatsapp ?? '');
      setDoctorCredentials(clinic.doctor_credentials ?? '');
      setFeeNote(clinic.consultation_fee_note ?? '');
    }
  }, [clinic]);

  const todayDate = getKolkataDateString();
  const sessionInfo = getClinicSessionInfo();
  const summary = useMemo(() => {
    if (!settings) return null;
    return buildDoctorSummary(settings, todayEntries);
  }, [settings, todayEntries]);

  const offlineBlocked = mode === 'supabase' && !isOnline;
  const canEditDoctor =
    mode === 'demo' ||
    staffProfile?.role === 'doctor' ||
    staffProfile?.role === 'admin';
  const controlsDisabled = offlineBlocked || saving || !canEditDoctor;
  const effectiveWhatsAppConfigured = Boolean(
    clinic?.clinic_whatsapp?.trim() || getConfiguredClinicWhatsApp()
  );

  const handleTogglePause = async () => {
    if (!settings || controlsDisabled) return;
    setSaving(true);
    try {
      await updateSettings({
        queue_paused: !settings.queue_paused,
        break_duration_minutes: settings.queue_paused ? null : settings.break_duration_minutes,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartBreak = async (minutes: number) => {
    if (controlsDisabled) return;
    const resumeAt = formatKolkataTime(addMinutes(new Date(), minutes));
    const autoNotice = `Doctor on ${minutes}-min break — expected resume around ${resumeAt}`;
    setNoticeText(autoNotice);
    setSaving(true);
    try {
      await updateSettings({
        queue_paused: true,
        break_duration_minutes: minutes,
        delay_notice: autoNotice,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSessionOverride = async (override: SessionOverride) => {
    if (controlsDisabled) return;
    setSaving(true);
    try {
      await updateSettings({ session_override: override });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateAverage = async (nextVal: number) => {
    const clamped = Math.max(3, Math.min(30, Math.round(nextVal)));
    setAvgMinutes(clamped);
    if (controlsDisabled) return;
    setSaving(true);
    try {
      await updateSettings({ avg_consult_minutes: clamped });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotice = async () => {
    if (controlsDisabled) return;
    setSaving(true);
    try {
      await updateSettings({ delay_notice: noticeText.trim().slice(0, 120) });
    } finally {
      setSaving(false);
    }
  };

  const handleClearNotice = async () => {
    if (controlsDisabled) return;
    setNoticeText('');
    setSaving(true);
    try {
      await updateSettings({ delay_notice: '', break_duration_minutes: null });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClinicProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (controlsDisabled) return;
    setSaving(true);
    try {
      await updateClinicProfile({
        full_address: fullAddress,
        maps_url: mapsUrl,
        clinic_phone: clinicPhone,
        clinic_whatsapp: clinicWhatsapp,
        doctor_credentials: doctorCredentials,
        consultation_fee_note: feeNote,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadDailyCsv = () => {
    if (!summary) return;
    const headers = [
      'clinic_date',
      'waiting',
      'in_consultation_token',
      'completed',
      'skipped',
      'no_show',
      'cancelled',
      'whatsapp_opt_in_count',
      'effective_avg_minutes',
      'avg_basis',
    ];
    const row = [
      todayDate,
      summary.waiting_count,
      summary.in_consultation_token ?? 'None',
      summary.completed_count,
      summary.skipped_count,
      summary.no_show_count,
      summary.cancelled_count,
      summary.whatsapp_opt_in_count,
      summary.effective_avg.minutes,
      summary.effective_avg.basis,
    ];
    const csv = `${headers.join(',')}\n${row.join(',')}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nowait-clinic-report-${todayDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const queuePaused = Boolean(settings?.queue_paused);
  const pauseActionLabel = queuePaused
    ? summary?.completed_count === 0 && summary?.in_consultation_token === null
      ? 'Start Consultation'
      : 'Resume Consultation'
    : 'Pause Consultation';

  const currentOverride = settings?.session_override ?? 'auto';
  const clinicStatus = settings
    ? deriveClinicStatus(
        settings,
        (summary?.waiting_count ?? 0) + (summary?.in_consultation_token ? 1 : 0)
      )
    : 'open';

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header isStaffPage />
      <OfflineBanner isOnline={isOnline} mode={mode} lang="en" />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-4 py-5 sm:py-7">
        {loading && !settings ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-600">Loading doctor controls...</p>
          </div>
        ) : error && !settings ? (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-700" aria-hidden="true" />
            <p className="mt-2 font-bold text-slate-900">Could not load doctor controls</p>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void retryLoad()}
              className="mt-4 min-h-[44px] rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white"
            >
              Retry
            </button>
          </div>
        ) : settings && summary ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  Doctor Controls {clinic ? `· ${clinic.doctor_name}` : ''}
                </h1>
                <p className="text-xs text-slate-600">
                  Date: {todayDate} (Asia/Kolkata) · Status: <strong className="uppercase">{clinicStatus}</strong>
                </p>
              </div>
              {!canEditDoctor && (
                <span className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
                  Read-only: Doctor or Admin role required to edit controls
                </span>
              )}
            </div>

            {!effectiveWhatsAppConfigured && (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-950"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
                <span>
                  <strong>WhatsApp setup needed:</strong> No clinic WhatsApp number is configured
                  yet. Add it below under <em>Clinic Profile &amp; Contact</em> (or set{' '}
                  <code>VITE_CLINIC_WHATSAPP</code>) to enable patient-to-clinic WhatsApp buttons.
                </span>
              </div>
            )}

            {/* Session open/close controls */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Session Open / Close Control</h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Scheduled IST sessions: 10:00 AM–1:00 PM &amp; 6:00–9:00 PM (
                    {sessionInfo.in_session
                      ? `Currently inside ${sessionInfo.current_session} session`
                      : `Outside scheduled hours — next: ${sessionInfo.next_session_label_en}`}
                    ).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2" role="group" aria-label="Session mode">
                  {(
                    [
                      { key: 'auto', label: 'Auto Schedule' },
                      { key: 'force_open', label: 'Force Open Session' },
                      { key: 'force_closed', label: 'Force Close' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => void handleSessionOverride(opt.key)}
                      className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        currentOverride === opt.key
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Consultation pause / resume + Break duration */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Stethoscope className="h-5 w-5 text-teal-700" aria-hidden="true" />
                    <h2 className="text-base font-bold text-slate-900">Consultation Queue State</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        queuePaused
                          ? 'border border-amber-300 bg-amber-100 text-amber-950'
                          : 'border border-teal-200 bg-teal-50 text-teal-900'
                      }`}
                    >
                      {queuePaused ? 'Paused' : 'Running'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    Pausing stops Reception from calling the next patient and hides numeric wait
                    estimates on tracking pages without cancelling tokens.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() => void handleTogglePause()}
                  className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-50 ${
                    queuePaused
                      ? 'bg-teal-700 hover:bg-teal-800'
                      : 'bg-amber-700 hover:bg-amber-800'
                  }`}
                >
                  {queuePaused ? (
                    <PlayCircle className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <PauseCircle className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>{pauseActionLabel}</span>
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs font-semibold text-slate-700">Quick Break Pause:</span>
                {BREAK_DURATIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => void handleStartBreak(mins)}
                    className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      settings.break_duration_minutes === mins && queuePaused
                        ? 'border-amber-400 bg-amber-100 text-amber-950'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {mins} min break
                  </button>
                ))}
              </div>
            </section>

            {/* Average consultation time + Delay notice */}
            <div className="grid gap-5 md:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-teal-700" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900">
                    Average Consultation Time
                  </h2>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Allowed 3–30 minutes (default 8). Updates patient wait ranges immediately.
                </p>

                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Decrease average minutes"
                    disabled={controlsDisabled || avgMinutes <= 3}
                    onClick={() => void handleUpdateAverage(avgMinutes - 1)}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <Minus className="h-5 w-5" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-2">
                    <label htmlFor="avg-consult-input" className="sr-only">
                      Average consultation minutes
                    </label>
                    <input
                      id="avg-consult-input"
                      type="number"
                      min={3}
                      max={30}
                      disabled={controlsDisabled}
                      value={avgMinutes}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) setAvgMinutes(val);
                      }}
                      onBlur={() => {
                        if (avgMinutes !== settings.avg_consult_minutes) {
                          void handleUpdateAverage(avgMinutes);
                        }
                      }}
                      className="h-12 w-20 rounded-xl border border-slate-300 text-center text-xl font-bold text-slate-900"
                    />
                    <span className="text-sm font-semibold text-slate-700">min</span>
                  </div>

                  <button
                    type="button"
                    aria-label="Increase average minutes"
                    disabled={controlsDisabled || avgMinutes >= 30}
                    onClick={() => void handleUpdateAverage(avgMinutes + 1)}
                    className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <Plus className="h-5 w-5" aria-hidden="true" />
                  </button>

                  {avgMinutes !== settings.avg_consult_minutes && (
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => void handleUpdateAverage(avgMinutes)}
                      className="ml-auto min-h-[44px] rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      Save
                    </button>
                  )}
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-[#FAF8F5] p-3 text-xs text-slate-700">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <span>
                    <strong>Emergency Priority Rule:</strong> When Reception flags an urgent patient
                    as Emergency Priority, they jump to the front of the waiting list without
                    renumbering existing tokens.
                  </span>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">Delay / Clinic Notice</h2>
                  <span className="text-xs font-medium text-slate-500">
                    {noticeText.length}/120
                  </span>
                </div>

                <label htmlFor="delay-notice-input" className="sr-only">
                  Delay notice shown to waiting patients
                </label>
                <textarea
                  id="delay-notice-input"
                  rows={2}
                  maxLength={120}
                  disabled={controlsDisabled}
                  value={noticeText}
                  onChange={(e) => setNoticeText(e.target.value)}
                  placeholder="Optional notice shown prominently on patient booking & tracking screens"
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400"
                />

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DELAY_PRESETS.map((preset) => (
                    <div key={preset.en} className="inline-flex rounded-lg border border-slate-200 bg-[#FAF8F5] text-xs">
                      <button
                        type="button"
                        disabled={controlsDisabled}
                        onClick={() => setNoticeText(preset.en)}
                        className="px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-200/70 disabled:opacity-50"
                      >
                        {preset.en}
                      </button>
                      <button
                        type="button"
                        disabled={controlsDisabled}
                        onClick={() => setNoticeText(preset.hi)}
                        className="border-l border-slate-200 px-2 py-1.5 font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                      >
                        हिं
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => void handleSaveNotice()}
                    className="min-h-[42px] rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    Save Notice
                  </button>
                  {settings.delay_notice && (
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => void handleClearNotice()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </section>
            </div>

            {/* Today summary + CSV export + Notification delivery status */}
            <section
              aria-label="Today's summary"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Today’s Summary</h2>
                <button
                  type="button"
                  onClick={handleDownloadDailyCsv}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download Daily Report (CSV)</span>
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3">
                  <p className="text-xs text-slate-600">Waiting</p>
                  <p className="mt-0.5 text-2xl font-extrabold text-teal-800">
                    {summary.waiting_count}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3">
                  <p className="text-xs text-slate-600">Current Token</p>
                  <p className="mt-0.5 text-2xl font-extrabold text-slate-900">
                    {summary.in_consultation_token !== null
                      ? `#${summary.in_consultation_token}`
                      : 'None'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3">
                  <p className="text-xs text-slate-600">Completed</p>
                  <p className="mt-0.5 text-2xl font-extrabold text-slate-900">
                    {summary.completed_count}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3">
                  <p className="text-xs text-slate-600">No-shows</p>
                  <p className="mt-0.5 text-2xl font-extrabold text-red-800">
                    {summary.no_show_count}
                  </p>
                  {summary.skipped_count > 0 && (
                    <p className="text-[11px] text-slate-600">
                      + {summary.skipped_count} skipped
                    </p>
                  )}
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-[#FAF8F5] p-3 sm:col-span-1">
                  <p className="text-xs text-slate-600">Expected Finish</p>
                  <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                    {summary.expected_finish_at
                      ? formatKolkataTime(summary.expected_finish_at)
                      : 'Done'}
                  </p>
                  {summary.excludes_pause_duration && summary.expected_finish_at && (
                    <p className="text-[11px] text-amber-800">excl. pause duration</p>
                  )}
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] px-4 py-3 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Estimate pace today: </span>
                  {summary.effective_avg.basis === 'rolling' ? (
                    <span>
                      Rolling average of <strong>{summary.effective_avg.minutes} min</strong> (last{' '}
                      {summary.effective_avg.sample_count} completed)
                    </span>
                  ) : (
                    <span>
                      Doctor default of <strong>{summary.effective_avg.minutes} min</strong> (
                      {summary.effective_avg.sample_count}/3 completed for rolling average)
                    </span>
                  )}
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-[#FAF8F5] px-4 py-3 text-xs text-slate-700">
                  <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <span>
                    <strong>Notification Delivery:</strong> {summary.whatsapp_opt_in_count} patients
                    opted into WhatsApp updates today. Updates use live page sync + manual{' '}
                    <code>wa.me</code> links (auto-SMS/WhatsApp push is off).
                  </span>
                </div>
              </div>
            </section>

            {/* Editable Clinic Contact, WhatsApp & Trust Settings */}
            <form
              onSubmit={(e) => void handleSaveClinicProfile(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-teal-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">
                  Clinic Profile, WhatsApp &amp; Contact Settings
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Editable without code changes. Shown on patient booking and tracking pages.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="clinic-address" className="block text-xs font-semibold text-slate-700">
                    Full Clinic Address
                  </label>
                  <input
                    id="clinic-address"
                    type="text"
                    disabled={controlsDisabled}
                    value={fullAddress}
                    onChange={(e) => setFullAddress(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="clinic-maps" className="block text-xs font-semibold text-slate-700">
                    Google Maps Directions URL
                  </label>
                  <input
                    id="clinic-maps"
                    type="url"
                    disabled={controlsDisabled}
                    value={mapsUrl}
                    onChange={(e) => setMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/?q=..."
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="clinic-phone" className="block text-xs font-semibold text-slate-700">
                    Clinic Phone (optional)
                  </label>
                  <input
                    id="clinic-phone"
                    type="tel"
                    disabled={controlsDisabled}
                    value={clinicPhone}
                    onChange={(e) => setClinicPhone(e.target.value)}
                    placeholder="e.g. +91 98XXXXXXXX"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="clinic-whatsapp" className="block text-xs font-semibold text-slate-700">
                    Clinic WhatsApp Number (for patient wa.me links)
                  </label>
                  <input
                    id="clinic-whatsapp"
                    type="tel"
                    disabled={controlsDisabled}
                    value={clinicWhatsapp}
                    onChange={(e) => setClinicWhatsapp(e.target.value)}
                    placeholder="e.g. 9198XXXXXXXX"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="doctor-creds" className="block text-xs font-semibold text-slate-700">
                    Doctor Credentials / Reg. Placeholder
                  </label>
                  <input
                    id="doctor-creds"
                    type="text"
                    disabled={controlsDisabled}
                    value={doctorCredentials}
                    onChange={(e) => setDoctorCredentials(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="fee-note" className="block text-xs font-semibold text-slate-700">
                    Consultation Fee / Payment Note
                  </label>
                  <input
                    id="fee-note"
                    type="text"
                    disabled={controlsDisabled}
                    value={feeNote}
                    onChange={(e) => setFeeNote(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="mt-4">
                <button
                  type="submit"
                  disabled={controlsDisabled}
                  className="min-h-[44px] rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  Save Clinic Contact Details
                </button>
              </div>
            </form>
          </>
        ) : null}
      </main>

      <Footer />
    </div>
  );
}
