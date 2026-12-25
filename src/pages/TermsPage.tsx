import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, FileText } from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../lib/usePageMeta';

export function TermsPage() {
  const { lang, clinic } = useQueue();
  usePageMeta(
    lang === 'hi' ? 'नियम व आपातकालीन चेतावनी — NoWait Clinic' : 'Terms & Disclaimer — NoWait Clinic',
    lang
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-teal-800">
            <FileText className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-xl font-bold text-slate-900">
              {lang === 'hi' ? 'नियम व आपातकालीन चेतावनी' : 'Terms of Use & Emergency Disclaimer'}
            </h1>
          </div>

          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <p className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'hi' ? 'आपातकालीन चेतावनी' : 'Medical Emergency Disclaimer'}</span>
            </p>
            <p className="mt-1 leading-relaxed">
              {clinic?.emergency_disclaimer ||
                'For medical emergencies, go to the nearest emergency hospital immediately — do not wait in an online token queue.'}
            </p>
          </div>

          {lang === 'hi' ? (
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              <p>
                <strong>अनुमानित समय:</strong> दिखाया गया इंतज़ार समय (patients ahead × औसत समय)
                केवल एक अनुमान है। डॉक्टर के केस के अनुसार असली समय कम या ज़्यादा हो सकता है।
              </p>
              <p>
                <strong>प्राथमिकता (Emergency Priority):</strong> गंभीर या आपातकालीन मरीज़ आने पर
                क्लिनिक रिसेप्शन उन्हें सामान्य कतार से आगे बुला सकता है।
              </p>
              <p>
                <strong>सत्र समय:</strong> ऑनलाइन टोकन केवल क्लिनिक सत्र के दौरान ही मान्य होते हैं और
                उसी दिन समाप्त हो जाते हैं।
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              <p>
                <strong>Approximate wait times:</strong> Wait ranges are computed from patients ahead
                multiplied by recent average consultation minutes. Actual consultation times vary.
              </p>
              <p>
                <strong>Emergency priority:</strong> Reception staff may prioritize urgent clinical
                cases ahead of the normal queue.
              </p>
              <p>
                <strong>Session validity:</strong> Tokens apply only to today’s active clinic date
                (`Asia/Kolkata`) and do not roll over to the next day.
              </p>
            </div>
          )}

          <Link
            to="/"
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{lang === 'hi' ? 'टोकन बुकिंग पर लौटें' : 'Back to Token Booking'}</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
