import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { usePageMeta } from '../lib/usePageMeta';

export function NotFoundPage() {
  usePageMeta('Page Not Found — NoWait Clinic', 'en');

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <Header />
      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-12">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Compass className="mx-auto h-10 w-10 text-teal-700" aria-hidden="true" />
          <h1 className="mt-3 text-2xl font-bold text-slate-900">Page not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            The page you opened does not exist. You can book a token or check clinic staff pages
            below.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Go to token booking</span>
            </Link>
            <Link
              to="/reception"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reception desk
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
