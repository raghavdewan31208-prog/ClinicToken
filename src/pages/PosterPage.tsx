import { useEffect, useState } from 'react';
import { AlertTriangle, Printer, QrCode } from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { generateBookingQrSvg, isLocalhostUrl, resolveBookingQrUrl } from '../lib/qrCode';
import { getConfiguredPublicAppUrl } from '../lib/supabaseClient';
import { usePageMeta } from '../lib/usePageMeta';

export function PosterPage() {
  const { clinic } = useQueue();
  usePageMeta('Printable QR Poster — NoWait Clinic', 'en');

  const fallbackOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://nowait-clinic.app';
  const bookingUrl = resolveBookingQrUrl(getConfiguredPublicAppUrl(), fallbackOrigin);
  const isLocalQr = isLocalhostUrl(bookingUrl);

  const [qrSvg, setQrSvg] = useState<string>('');

  useEffect(() => {
    let active = true;
    void generateBookingQrSvg(bookingUrl).then((svg) => {
      if (active) setQrSvg(svg);
    });
    return () => {
      active = false;
    };
  }, [bookingUrl]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header isStaffPage />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Clinic Waiting-Area QR Poster</h1>
            <p className="text-sm text-slate-600">
              Prints cleanly on one A4 sheet for reception or clinic entrance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-bold text-white shadow-sm hover:bg-teal-800"
          >
            <Printer className="h-4.5 w-4.5" aria-hidden="true" />
            <span>Print A4 Poster</span>
          </button>
        </div>

        {isLocalQr && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
            <div>
              <p className="font-bold">Demo QR — do not print for live use</p>
              <p className="mt-0.5 text-xs leading-relaxed">
                This QR encodes a local development address (<code>{bookingUrl}</code>). For real
                clinic printing, set <code>VITE_PUBLIC_APP_URL</code> in <code>.env</code> or open
                this page from your deployed production domain.
              </p>
            </div>
          </div>
        )}

        {/* Printable A4 sheet */}
        <article className="print-only-poster mx-auto max-w-2xl rounded-3xl border-2 border-teal-700 bg-white p-8 text-center shadow-md sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-4 py-1.5 text-sm font-bold text-teal-900">
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>NoWait Clinic</span>
          </div>

          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
            {clinic?.name ?? 'Sunrise Family Clinic'}
          </h2>
          <p className="mt-1 text-base font-medium text-slate-700">
            {clinic
              ? `${clinic.doctor_name} · ${clinic.speciality} · ${clinic.area}`
              : 'Dr. A. Sharma · General Physician · Ghaziabad'}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {clinic?.timings ?? '10:00 AM–1:00 PM and 6:00–9:00 PM'}
          </p>

          <div className="mt-6 rounded-2xl bg-teal-700 px-6 py-4 text-white">
            <p className="text-xl font-bold">Scan to take your token</p>
            <p className="mt-1 text-lg font-semibold" lang="hi">
              टोकन लेने के लिए स्कैन करें
            </p>
          </div>

          {/* QR SVG container */}
          <div className="mx-auto mt-6 flex h-64 w-64 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white p-3">
            {qrSvg ? (
              <div
                aria-label={`QR code encoding ${bookingUrl}`}
                className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <span className="text-sm text-slate-500">Generating QR...</span>
            )}
          </div>

          <p className="mt-3 font-mono text-sm font-semibold break-all text-slate-800">
            {bookingUrl}
          </p>

          {/* 3 bilingual steps */}
          <div className="mt-7 grid gap-3 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wide text-teal-800">Step 1</p>
              <p className="mt-1 text-sm font-bold text-slate-900">Scan QR Code</p>
              <p className="mt-0.5 text-xs text-slate-700" lang="hi">
                फ़ोन कैमरे से QR स्कैन करें
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wide text-teal-800">Step 2</p>
              <p className="mt-1 text-sm font-bold text-slate-900">Enter Name & Mobile</p>
              <p className="mt-0.5 text-xs text-slate-700" lang="hi">
                नाम और 10 अंकों का नंबर भरें
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wide text-teal-800">Step 3</p>
              <p className="mt-1 text-sm font-bold text-slate-900">Track Live Turn</p>
              <p className="mt-0.5 text-xs text-slate-700" lang="hi">
                अपनी बारी आने पर ही पहुँचें
              </p>
            </div>
          </div>

          <p className="mt-6 text-xs font-medium text-slate-600">
            “Token ghar se, wait bina line ke.” · Take your token from home. Arrive when it&apos;s
            your turn.
          </p>
        </article>
      </main>

      <Footer />
    </div>
  );
}
