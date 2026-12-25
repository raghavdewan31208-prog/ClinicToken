import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoSeedState } from '../data/demoSeed';
import { DEMO_STORAGE_KEY, loadDemoState, resetDemoState, saveDemoState } from './demoStore';
import { bookTokenInState } from './queueLogic';

describe('demoSeed and demoStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('seeds deterministic fictional clinic and 8 patients matching Section 9 distribution', () => {
    const fixedNow = new Date('2026-12-25T07:00:00.000Z');
    const seed = createDemoSeedState(fixedNow);

    expect(seed.clinic.name).toBe('Sunrise Family Clinic');
    expect(seed.clinic.area).toBe('Ghaziabad');
    expect(seed.settings.avg_consult_minutes).toBe(8);
    expect(seed.settings.bookings_open).toBe(true);
    expect(seed.settings.queue_paused).toBe(false);
    expect(seed.settings.delay_notice).toBe('');

    expect(seed.entries).toHaveLength(8);
    expect(seed.entries.filter((e) => e.status === 'completed')).toHaveLength(2);
    expect(seed.entries.filter((e) => e.status === 'in_consultation')).toHaveLength(1);
    expect(seed.entries.filter((e) => e.status === 'waiting')).toHaveLength(4);
    expect(seed.entries.filter((e) => e.status === 'skipped')).toHaveLength(1);
    expect(seed.entries.filter((e) => e.status === 'waiting' && e.is_priority)).toHaveLength(1);
  });

  it('persists state in localStorage and restores exact seed on reset', () => {
    const morningSessionNow = new Date('2026-12-25T05:00:00.000Z'); // 10:30 AM IST
    const initial = loadDemoState(morningSessionNow);
    const booked = bookTokenInState(
      initial,
      {
        patientName: 'Test Patient',
        mobile: '9876543210',
        visitType: 'first_visit',
        source: 'online',
      },
      morningSessionNow
    );
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;

    saveDemoState(booked.state, false);
    const reloaded = JSON.parse(window.localStorage.getItem(DEMO_STORAGE_KEY)!);
    expect(reloaded.entries).toHaveLength(9);

    const reset = resetDemoState(morningSessionNow);
    expect(reset.entries).toHaveLength(8);
  });
});
