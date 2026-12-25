import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { PublicClinicSummary, StaffProfile } from '../types';

const authState: {
  user: { id: string; email: string | null } | null;
  profile: StaffProfile | null;
} = {
  user: null,
  profile: null,
};

const mockPublicSummary: PublicClinicSummary = {
  clinic: {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Sunrise Family Clinic',
    doctor_name: 'Dr. A. Sharma',
    speciality: 'General Physician',
    area: 'Ghaziabad',
    timings: '10:00 AM–1:00 PM and 6:00–9:00 PM',
    full_address: 'Placeholder Address',
    maps_url: '',
    clinic_phone: '',
    clinic_whatsapp: '',
    doctor_credentials: 'MBBS',
    consultation_fee_note: 'Paid at clinic',
    emergency_disclaimer: 'Visit emergency hospital in emergencies.',
    created_at: '2026-12-25T04:00:00.000Z',
  },
  settings: {
    clinic_id: '11111111-1111-4111-8111-111111111111',
    bookings_open: true,
    queue_paused: false,
    session_override: 'force_open',
    break_duration_minutes: null,
    delay_notice: '',
    avg_consult_minutes: 8,
    updated_at: '2026-12-25T04:00:00.000Z',
    updated_by: null,
  },
  clinic_status: 'open',
  session_info: {
    in_session: true,
    current_session: 'morning',
    phase: 'morning',
    next_session_label_en: 'Today at 6:00 PM',
    next_session_label_hi: 'आज शाम 6:00 बजे',
  },
  today_date: '2026-12-25',
  current_token: 4,
  waiting_count: 3,
  effective_avg_minutes: 8,
  next_wait_range: { low: 26, high: 40, estimate: 32, is_next: false },
  expected_finish_at: '2026-12-25T06:00:00.000Z',
};

vi.mock('../lib/supabaseClient', async () => {
  const actual = await vi.importActual<typeof import('../lib/supabaseClient')>(
    '../lib/supabaseClient'
  );
  return {
    ...actual,
    isSupabaseConfigured: () => true,
    fetchPublicClinicSummaryRpc: vi.fn(async () => mockPublicSummary),
    getAuthSessionAndProfile: vi.fn(async () => ({
      user: authState.user,
      profile: authState.profile,
    })),
    fetchStaffQueueState: vi.fn(async () => ({
      clinic: mockPublicSummary.clinic,
      settings: mockPublicSummary.settings,
      entries: [],
    })),
    subscribeStaffAuthChanges: () => () => {},
    subscribePublicQueuePing: (_id: string, _cb: () => void, onStatus?: (s: 'connected') => void) => {
      onStatus?.('connected');
      return () => {};
    },
    subscribeStaffRealtime: () => () => {},
  };
});

import { QueueProvider } from '../context/QueueContext';
import { ProtectedStaffRoute } from '../components/ProtectedStaffRoute';
import { BookingPage } from './BookingPage';
import { ReceptionPage } from './ReceptionPage';
import { DoctorPage } from './DoctorPage';
import { PosterPage } from './PosterPage';
import { LoginPage } from './LoginPage';

function renderLiveRoute(initialRoute: string) {
  return render(
    <QueueProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/" element={<BookingPage />} />
          <Route path="/login" element={<LoginPage />} />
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
        </Routes>
      </MemoryRouter>
    </QueueProvider>
  );
}

describe('Live Mode staff auth & privacy boundaries', () => {
  beforeEach(() => {
    authState.user = null;
    authState.profile = null;
  });

  it('redirects unauthenticated users away from /reception, /doctor, and /poster to /login with zero patient data exposed', async () => {
    for (const route of ['/reception', '/doctor', '/poster']) {
      const { unmount } = renderLiveRoute(route);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /Clinic Staff Sign In/i })).toBeInTheDocument();
      });
      expect(screen.queryByText(/Neha Verma/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/9000000004/i)).not.toBeInTheDocument();
      unmount();
    }
  });

  it('hides Reception, Doctor, and QR Poster links on public BookingPage in Live Mode', async () => {
    renderLiveRoute('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sunrise Family Clinic' })).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: 'Reception' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Doctor' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'QR Poster' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Demo Staff/i })).not.toBeInTheDocument();
  });

  it('enforces role-based separation between doctor and reception routes', async () => {
    authState.user = { id: 'doc-1', email: 'doc@clinic.test' };
    authState.profile = {
      id: 'doc-1',
      clinic_id: mockPublicSummary.clinic.id,
      role: 'doctor',
      display_name: 'Dr. Sharma',
    };

    const { unmount } = renderLiveRoute('/reception');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Role Access Restricted/i })).toBeInTheDocument();
    });
    unmount();

    authState.user = { id: 'rec-1', email: 'rec@clinic.test' };
    authState.profile = {
      id: 'rec-1',
      clinic_id: mockPublicSummary.clinic.id,
      role: 'reception',
      display_name: 'Front Desk',
    };

    renderLiveRoute('/doctor');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Role Access Restricted/i })).toBeInTheDocument();
    });
  });
});
