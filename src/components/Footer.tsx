import { Link } from 'react-router-dom';
import { useQueue } from '../context/QueueContext';
import { getPatientCopy } from '../lib/i18n';

export function Footer() {
  const { mode, lang } = useQueue();
  const copy = getPatientCopy(lang);

  return (
    <footer className="no-print mt-auto border-t border-slate-200 bg-white/80 py-5 text-xs text-slate-600">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-slate-800">
            NoWait Clinic · {mode === 'demo' ? copy.demoMode : copy.liveMode}
          </p>
          {mode === 'demo' && <p className="mt-0.5 text-slate-600">{copy.demoSingleBrowser}</p>}
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
          <Link to="/" className="hover:text-teal-800 hover:underline">
            {copy.patientBookingLink}
          </Link>
          <Link to="/privacy" className="hover:text-teal-800 hover:underline">
            {copy.privacyLink}
          </Link>
          <Link to="/terms" className="hover:text-teal-800 hover:underline">
            {copy.termsLink}
          </Link>
          {mode === 'demo' && (
            <>
              <Link to="/reception" className="hover:text-teal-800 hover:underline">
                {copy.receptionLink}
              </Link>
              <Link to="/doctor" className="hover:text-teal-800 hover:underline">
                {copy.doctorLink}
              </Link>
              <Link to="/poster" className="hover:text-teal-800 hover:underline">
                {copy.posterLink}
              </Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}
