import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Clock,
  Languages,
  LogOut,
  QrCode,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import { getPatientCopy } from '../lib/i18n';

interface HeaderProps {
  isStaffPage?: boolean;
}

export function Header({ isStaffPage = false }: HeaderProps) {
  const { mode, lang, setLang, staffProfile, staffUser, signOutStaff } = useQueue();
  const copy = getPatientCopy(lang);
  const location = useLocation();
  const [staffMenuOpen, setStaffMenuOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 hover:text-teal-800"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Clock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span>NoWait Clinic</span>
          </Link>

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              mode === 'demo'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-teal-200 bg-teal-50 text-teal-900'
            }`}
          >
            {mode === 'demo' ? copy.demoMode : copy.liveMode}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isStaffPage && (
            <>
              <div
                className="inline-flex rounded-xl border border-slate-200 bg-[#FAF8F5] p-0.5"
                role="group"
                aria-label={copy.languageSelectionAria}
              >
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  aria-pressed={lang === 'en'}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    lang === 'en'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>EN</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLang('hi')}
                  aria-pressed={lang === 'hi'}
                  className={`inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    lang === 'hi'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  <span>हिंदी</span>
                </button>
              </div>

              {mode === 'demo' && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setStaffMenuOpen((prev) => !prev)}
                    aria-expanded={staffMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <span>{copy.staffMenu}</span>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  {staffMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                    >
                      <Link
                        to="/reception"
                        role="menuitem"
                        onClick={() => setStaffMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-900"
                      >
                        <Users className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.receptionLink}</span>
                      </Link>
                      <Link
                        to="/doctor"
                        role="menuitem"
                        onClick={() => setStaffMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-900"
                      >
                        <Stethoscope className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.doctorLink}</span>
                      </Link>
                      <Link
                        to="/poster"
                        role="menuitem"
                        onClick={() => setStaffMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-900"
                      >
                        <QrCode className="h-4 w-4" aria-hidden="true" />
                        <span>{copy.posterLink}</span>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {isStaffPage && (
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'demo' ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Demo Access</span>
                </span>
              ) : staffUser ? (
                <div className="flex items-center gap-2">
                  <span className="hidden text-xs font-medium text-slate-600 sm:inline">
                    {staffProfile
                      ? `${staffProfile.display_name} (${staffProfile.role})`
                      : staffUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOutStaff()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {isStaffPage && (
        <nav
          aria-label="Staff navigation"
          className="border-t border-slate-100 bg-[#FAF8F5]"
        >
          <div className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4 py-2">
            <Link
              to="/reception"
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
                isActive('/reception')
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Reception</span>
            </Link>
            <Link
              to="/doctor"
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
                isActive('/doctor')
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
              <span>Doctor</span>
            </Link>
            <Link
              to="/poster"
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
                isActive('/poster')
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>QR Poster</span>
            </Link>
            <Link
              to="/"
              className="ml-auto inline-flex min-h-[38px] shrink-0 items-center rounded-lg px-3 text-sm font-medium text-teal-800 hover:bg-teal-50"
            >
              Patient Booking
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
