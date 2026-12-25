import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../lib/usePageMeta';

export function PrivacyPage() {
  const { lang, clinic } = useQueue();
  usePageMeta(lang === 'hi' ? 'गोपनीयता नीति — NoWait Clinic' : 'Privacy Policy — NoWait Clinic', lang);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 text-teal-800">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-xl font-bold text-slate-900">
              {lang === 'hi' ? 'गोपनीयता नीति (Privacy Policy)' : 'Privacy Policy'}
            </h1>
          </div>

          {lang === 'hi' ? (
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              <p>
                <strong>हम क्या जानकारी लेते हैं:</strong> {clinic?.name ?? 'क्लिनिक'} केवल आपका नाम,
                10 अंकों का मोबाइल नंबर और आने का कारण (Visit Type) टोकन कतार चलाने के लिए लेता है।
              </p>
              <p>
                <strong>कोई मेडिकल रिकॉर्ड नहीं:</strong> हम कोई बीमारी का विवरण, दवा की पर्ची, जांच रिपोर्ट
                या भुगतान विवरण सेव नहीं करते।
              </p>
              <p>
                <strong>निजी ट्रैकिंग लिंक:</strong> हर टोकन के लिए एक अलग गोपनीय UUID लिंक बनता है जिस पर
                गोपनीयता के लिए केवल पहला नाम दिखता है और दूसरे मरीज़ों का डेटा कभी नहीं दिखता।
              </p>
              <p>
                <strong>मोबाइल नंबर सुरक्षा:</strong> लाइव मोड में रिसेप्शन स्क्रीन पर नंबर छिपा (masked)
                रहता है और केवल अधिकृत स्टाफ ही कॉल करने के लिए इसे देख सकता है।
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              <p>
                <strong>What we collect:</strong> {clinic?.name ?? 'The clinic'} collects only your
                name, 10-digit mobile number, visit type, and optional WhatsApp update opt-in solely
                to manage today’s token queue.
              </p>
              <p>
                <strong>No medical records:</strong> NoWait Clinic does not store diagnoses,
                prescriptions, lab reports, or online payment details.
              </p>
              <p>
                <strong>Private tracking links:</strong> Each booking generates a random unguessable
                UUID tracking URL displaying only your first name and aggregate queue progress —
                never another patient’s details.
              </p>
              <p>
                <strong>Staff access & mobile masking:</strong> Patient mobile numbers are masked by
                default on Reception (`98XXXXXX10`). Revealing a number requires an authorized staff
                account and records an audit event.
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
