import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useQueue } from '../context/QueueContext';
import type { StaffRole } from '../types';

interface ProtectedStaffRouteProps {
  children: ReactNode;
  allowedRoles?: StaffRole[];
}

export function ProtectedStaffRoute({ children, allowedRoles }: ProtectedStaffRouteProps) {
  const { mode, authLoading, staffUser, staffProfile, sessionExpired, signOutStaff } = useQueue();
  const location = useLocation();

  if (mode === 'demo') {
    return <>{children}</>;
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-slate-600">
        Verifying clinic staff session...
      </div>
    );
  }

  if (!staffUser) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
    const expiredQuery = sessionExpired ? '&expired=1' : '';
    return <Navigate to={`/login?redirect=${redirect}${expiredQuery}`} replace />;
  }

  if (!staffProfile) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-700" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Staff Profile Missing</h1>
          <p className="mt-2 text-sm text-slate-600">
            This account is signed in, but no clinic role (reception, doctor, or admin) is
            assigned in the profiles table yet.
          </p>
          <button
            type="button"
            onClick={() => void signOutStaff()}
            className="mt-5 min-h-[44px] rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(staffProfile.role)) {
    const fallbackRoute = staffProfile.role === 'doctor' ? '/doctor' : '/reception';
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-amber-300 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-700" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Role Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your signed-in role (<strong>{staffProfile.role}</strong>) does not have permission to
            open this page.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              to={fallbackRoute}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Go to my dashboard
            </Link>
            <button
              type="button"
              onClick={() => void signOutStaff()}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
