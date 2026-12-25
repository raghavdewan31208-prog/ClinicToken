import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueueProvider, useQueue } from '../context/QueueContext';
import { ToastContainer } from '../components/ToastContainer';
import { ReceptionPage } from './ReceptionPage';
import { loadDemoState } from '../lib/demoStore';

function ReceptionHarness() {
  const { toasts, dismissToast } = useQueue();
  return (
    <>
      <ReceptionPage />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

function renderReception() {
  return render(
    <QueueProvider>
      <MemoryRouter initialEntries={['/reception']}>
        <ReceptionHarness />
      </MemoryRouter>
    </QueueProvider>
  );
}

describe('ReceptionPage behavior', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('masks current patient mobile until Reveal is clicked and records an audit event', async () => {
    renderReception();

    expect(screen.getByText('90XXXXXX04')).toBeInTheDocument();
    expect(screen.queryByText('9000000004')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reveal/i }));

    await waitFor(() => {
      expect(screen.getByText('9000000004')).toBeInTheDocument();
    });

    const state = loadDemoState();
    expect(state.events.some((e) => e.event_type === 'mobile_revealed')).toBe(true);
  });

  it('shows inline validation errors beside Walk-in fields', () => {
    renderReception();

    fireEvent.change(screen.getByLabelText(/Mobile \(optional\)/i), {
      target: { value: '12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Walk-in' }));

    expect(screen.getByText(/Enter patient name \(2–60 characters\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Mobile must be 10 digits starting with 6–9/i)).toBeInTheDocument();
  });

  it('requires dual-token confirmation on Complete & Call Next and supports Undo', async () => {
    renderReception();

    // Token #4 is in consultation, Priority Token #7 (Mohan Lal) is first in service order
    const callNextBtn = screen.getAllByRole('button', {
      name: /Complete #4 & Call Next \(Token #7\)/i,
    })[0];
    fireEvent.click(callNextBtn);

    // Confirmation dialog names both tokens
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Complete Token #4 & Call Token #7\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Complete & Call Next' }));

    await waitFor(() => {
      expect(screen.getByText(/Completed #4 & called #7/i)).toBeInTheDocument();
    });

    // Undo restores Token #4 to consultation
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() => {
      expect(screen.getByText('Neha Verma')).toBeInTheDocument();
    });
  });
});
