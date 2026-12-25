import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueueProvider } from '../context/QueueContext';
import { BookingPage } from './BookingPage';
import { TrackingPage } from './TrackingPage';
import { loadDemoState, saveDemoState } from '../lib/demoStore';
import { updateSettingsInState } from '../lib/queueLogic';

const MORNING_IST = new Date('2026-12-25T05:00:00.000Z'); // 10:30 AM IST
const LUNCH_GAP_IST = new Date('2026-12-25T09:00:00.000Z'); // 2:30 PM IST

function renderBookingApp() {
  return render(
    <QueueProvider>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<BookingPage />} />
          <Route path="/track/:trackingId" element={<TrackingPage />} />
        </Routes>
      </MemoryRouter>
    </QueueProvider>
  );
}

describe('BookingPage behavior', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(MORNING_IST);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('toggles Hindi/English across clinic info, aria labels, and inline validation errors', () => {
    renderBookingApp();

    // Switch to Hindi
    fireEvent.click(screen.getByRole('button', { name: 'हिंदी' }));
    expect(screen.getByRole('heading', { name: 'अपना टोकन लें' })).toBeInTheDocument();
    expect(screen.getByLabelText('क्लिनिक विवरण और लाइव कतार सारांश')).toBeInTheDocument();

    // Submit empty form -> Hindi validation error
    fireEvent.click(screen.getByRole('button', { name: /मेरा टोकन बुक करें/i }));
    expect(screen.getByText('कृपया मरीज़ का नाम लिखें।')).toBeInTheDocument();

    // Switch back to English
    fireEvent.click(screen.getByRole('button', { name: /EN/i }));
    expect(screen.getByRole('heading', { name: 'Take Your Token' })).toBeInTheDocument();
  });

  it('blocks duplicate active mobile and links to the existing tracking page', async () => {
    renderBookingApp();

    fireEvent.change(screen.getByLabelText(/Patient Name/i), {
      target: { value: 'Amit Kumar' },
    });
    // 9000000005 is active Token #5 in demoSeed
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
      target: { value: '+91 90000 00005' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Get My Token/i }));

    expect(
      await screen.findByText(/You already have an active token today/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open my tracking page/i })).toHaveAttribute(
      'href',
      '/track/00000000-0000-4000-8000-000000000005'
    );
  });

  it('disables form when bookings are paused while explaining why', () => {
    const state = loadDemoState(MORNING_IST);
    saveDemoState(updateSettingsInState(state, { bookings_open: false }, MORNING_IST), false);

    renderBookingApp();

    expect(screen.getByText(/New online bookings are currently paused/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Patient Name/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /Get My Token/i })).toBeDisabled();
  });

  it('disables booking outside IST session hours and shows next session time in EN and HI', () => {
    vi.setSystemTime(LUNCH_GAP_IST); // 2:30 PM IST
    renderBookingApp();

    expect(screen.getByText(/Clinic is currently closed/i)).toBeInTheDocument();
    expect(screen.getByText(/Next session:\s*Today at 6:00 PM/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Patient Name/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: /Get My Token/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'हिंदी' }));
    expect(screen.getByText(/क्लिनिक अभी बंद है/i)).toBeInTheDocument();
    expect(screen.getByText(/अगला सत्र:\s*आज शाम 6:00 बजे/i)).toBeInTheDocument();
  });
});
