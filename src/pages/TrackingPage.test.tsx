import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueueProvider } from '../context/QueueContext';
import { TrackingPage } from './TrackingPage';
import { BookingPage } from './BookingPage';
import { loadDemoState, saveDemoState } from '../lib/demoStore';
import { updateSettingsInState } from '../lib/queueLogic';

const MORNING_IST = new Date('2026-12-25T05:00:00.000Z'); // 10:30 AM IST

function renderTracking(trackingId: string) {
  return render(
    <QueueProvider>
      <MemoryRouter initialEntries={[`/track/${trackingId}`]}>
        <Routes>
          <Route path="/" element={<BookingPage />} />
          <Route path="/track/:trackingId" element={<TrackingPage />} />
        </Routes>
      </MemoryRouter>
    </QueueProvider>
  );
}

describe('TrackingPage behavior', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(MORNING_IST);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows friendly not-found screen for invalid tracking ID without leaking other tokens', async () => {
    renderTracking('unknown-uuid-1234');

    await waitFor(() => {
      expect(screen.getByText(/Tracking link not found/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Neha/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/9000000004/i)).not.toBeInTheDocument();
  });

  it('shows first name with privacy label, hides estimates when paused, and displays doctor notice', async () => {
    const state = loadDemoState(MORNING_IST);
    saveDemoState(
      updateSettingsInState(
        state,
        {
          queue_paused: true,
          delay_notice: 'Doctor delayed by 15 minutes',
        },
        MORNING_IST
      ),
      false
    );

    // Token #5 is "Amit Kumar" (waiting)
    renderTracking('00000000-0000-4000-8000-000000000005');

    await waitFor(() => {
      expect(screen.getByText('#5')).toBeInTheDocument();
    });
    expect(screen.getByText('Amit')).toBeInTheDocument();
    expect(screen.getByText(/First name shown for privacy/i)).toBeInTheDocument();
    expect(screen.queryByText('Amit Kumar')).not.toBeInTheDocument();
    expect(screen.queryByText('Neha Verma')).not.toBeInTheDocument();
    expect(screen.getByText(/Doctor delayed by 15 minutes/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Queue is paused — estimates will update when it resumes/i)
    ).toBeInTheDocument();
  });

  it('shows called-turn alert banner when token is in_consultation', async () => {
    // Token #4 is in_consultation in demoSeed
    renderTracking('00000000-0000-4000-8000-000000000004');

    await waitFor(() => {
      expect(screen.getByText(/It's your turn — Token #4!/i)).toBeInTheDocument();
    });
  });

  it('cancels a waiting token after confirmation and exposes Book a new token', async () => {
    renderTracking('00000000-0000-4000-8000-000000000005');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Cancel my token/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancel my token/i }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, cancel token/i }));

    await waitFor(() => {
      expect(screen.getByText(/You cancelled this token/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Book a new token/i })).toBeInTheDocument();
  });
});
