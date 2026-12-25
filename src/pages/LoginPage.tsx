import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../lib/usePageMeta';

export function LoginPage() {
  const { mode, signInStaff } = useQueue();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  usePageMeta('Staff Login — NoWait Clinic', 'en');

  const rawRedirect = searchParams.get('redirect') ?? '/reception';
  const isExpired = searchParams.get('expired') === '1';
  const safeRedirect =
    rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/reception';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInStaff(email, password);
      if (!res.ok) {
        setError(res.error ?? 'Could not sign in.');
        return;
      }
      navigate(safeRedirect, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header />

      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10">
        {mode === 'demo' ? (
          <section className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Demo Mode Access</span>
            </div>
            <h1 className="mt-3 text-xl font-bold text-slate-900">No login needed in Demo Mode</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Demo Mode runs locally in your browser so you can test the clinic workflow without
              creating staff accounts. Staff login activates automatically when Supabase environment
              variables are configured.
            </p>

            <div className="mt-5 grid gap-2.5">
              <Link
                to="/reception"
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Open Reception Dashboard</span>
              </Link>
              <Link
                to="/doctor"
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
                <span>Open Doctor Controls</span>
              </Link>
            </div>
          </section>
        ) : (
          <section className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <LogIn className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h1 className="text-xl font-bold text-slate-900">Clinic Staff Sign In</h1>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Sign in with your Supabase clinic staff credentials to manage the live queue.
            </p>

            {isExpired && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950"
              >
                Your staff session expired. Please sign in again.
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label htmlFor="staff-email" className="block text-sm font-semibold text-slate-800">
                  Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="staff-password"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Password
                </label>
                <input
                  id="staff-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] w-full rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
