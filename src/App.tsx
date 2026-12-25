import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueueProvider, useQueue } from './context/QueueContext';
import { ToastContainer } from './components/ToastContainer';
import { ProtectedStaffRoute } from './components/ProtectedStaffRoute';
import { BookingPage } from './pages/BookingPage';
import { TrackingPage } from './pages/TrackingPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { NotFoundPage } from './pages/NotFoundPage';

// Lazy-load staff/poster routes so patients loading / or /track/:id only fetch
// the minimal patient bundle on mobile connections.
const ReceptionPage = lazy(() =>
  import('./pages/ReceptionPage').then((m) => ({ default: m.ReceptionPage }))
);
const DoctorPage = lazy(() =>
  import('./pages/DoctorPage').then((m) => ({ default: m.DoctorPage }))
);
const PosterPage = lazy(() =>
  import('./pages/PosterPage').then((m) => ({ default: m.PosterPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] px-4 text-sm font-medium text-slate-600">
      Loading NoWait Clinic...
    </div>
  );
}

function AppRoutes() {
  const { toasts, dismissToast } = useQueue();

  return (
    <>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<BookingPage />} />
          <Route path="/track/:trackingId" element={<TrackingPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route
            path="/reception"
            element={
              <ProtectedStaffRoute allowedRoles={['reception', 'admin']}>
                <ReceptionPage />
              </ProtectedStaffRoute>
            }
          />
          <Route
            path="/doctor"
            element={
              <ProtectedStaffRoute allowedRoles={['doctor', 'admin']}>
                <DoctorPage />
              </ProtectedStaffRoute>
            }
          />
          <Route
            path="/poster"
            element={
              <ProtectedStaffRoute allowedRoles={['reception', 'doctor', 'admin']}>
                <PosterPage />
              </ProtectedStaffRoute>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export function App() {
  return (
    <QueueProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueueProvider>
  );
}

export default App;
