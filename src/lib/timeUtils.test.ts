import { describe, expect, it } from 'vitest';
import {
  addMinutes,
  formatDurationMinutes,
  formatKolkataDate,
  formatKolkataTime,
  getClinicSessionInfo,
  getKolkataDateString,
  getKolkataMinutesSinceMidnight,
  minutesBetween,
} from './timeUtils';

describe('timeUtils (Asia/Kolkata invariant)', () => {
  it('computes YYYY-MM-DD in Asia/Kolkata across UTC midnight boundary', () => {
    // 2026-12-25T18:35:00Z is 2026-12-26 00:05:00 IST (+05:30)
    const utcEvening = new Date('2026-12-25T18:35:00.000Z');
    expect(getKolkataDateString(utcEvening)).toBe('2026-12-26');

    // 2026-12-25T18:20:00Z is 2026-12-25 23:50:00 IST (+05:30)
    const beforeIstMidnight = new Date('2026-12-25T18:20:00.000Z');
    expect(getKolkataDateString(beforeIstMidnight)).toBe('2026-12-25');
  });

  it('formats 12-hour AM/PM clock time in Asia/Kolkata', () => {
    // 2026-12-25T13:50:00Z -> 19:20 IST -> 7:20 PM
    expect(formatKolkataTime('2026-12-25T13:50:00.000Z')).toBe('7:20 PM');
    // 2026-12-25T04:45:00Z -> 10:15 IST -> 10:15 AM
    expect(formatKolkataTime('2026-12-25T04:45:00.000Z')).toBe('10:15 AM');
    // Midnight IST: 2026-12-25T18:30:00Z -> 12:00 AM
    expect(formatKolkataTime('2026-12-25T18:30:00.000Z')).toBe('12:00 AM');
  });

  it('formats clinic_date YYYY-MM-DD cleanly for display', () => {
    expect(formatKolkataDate('2026-12-25')).toBe('25 Dec 2026');
  });

  it('adds minutes accurately without mutating source date', () => {
    const start = new Date('2026-12-25T13:00:00.000Z');
    const shifted = addMinutes(start, 24);
    expect(shifted.toISOString()).toBe('2026-12-25T13:24:00.000Z');
    expect(start.toISOString()).toBe('2026-12-25T13:00:00.000Z');
  });

  it('computes rounded non-negative minutes between timestamps', () => {
    expect(
      minutesBetween('2026-12-25T10:00:00.000Z', '2026-12-25T10:09:30.000Z')
    ).toBe(10);
    expect(
      minutesBetween('2026-12-25T10:10:00.000Z', '2026-12-25T10:05:00.000Z')
    ).toBe(0);
  });

  it('formats waited duration cleanly', () => {
    expect(formatDurationMinutes(0)).toBe('<1m');
    expect(formatDurationMinutes(14)).toBe('14m');
    expect(formatDurationMinutes(75)).toBe('1h 15m');
  });

  it('computes IST clinic session phases (10:00-13:00 and 18:00-21:00)', () => {
    // 9:30 AM IST = 04:00Z -> before morning
    const beforeMorning = new Date('2026-12-25T04:00:00.000Z');
    expect(getKolkataMinutesSinceMidnight(beforeMorning)).toBe(9 * 60 + 30);
    expect(getClinicSessionInfo(beforeMorning)).toEqual({
      in_session: false,
      current_session: null,
      phase: 'before_morning',
      next_session_label_en: 'Today at 10:00 AM',
      next_session_label_hi: 'आज सुबह 10:00 बजे',
    });

    // 10:00 AM IST = 04:30Z -> morning session start (inclusive)
    const morningStart = new Date('2026-12-25T04:30:00.000Z');
    expect(getClinicSessionInfo(morningStart).in_session).toBe(true);
    expect(getClinicSessionInfo(morningStart).current_session).toBe('morning');

    // 1:00 PM IST = 07:30Z -> lunch gap start (13:00 is outside morning session)
    const lunchGap = new Date('2026-12-25T07:30:00.000Z');
    expect(getClinicSessionInfo(lunchGap)).toEqual({
      in_session: false,
      current_session: null,
      phase: 'lunch_gap',
      next_session_label_en: 'Today at 6:00 PM',
      next_session_label_hi: 'आज शाम 6:00 बजे',
    });

    // 7:15 PM IST = 13:45Z -> evening session
    const evening = new Date('2026-12-25T13:45:00.000Z');
    expect(getClinicSessionInfo(evening).in_session).toBe(true);
    expect(getClinicSessionInfo(evening).current_session).toBe('evening');

    // 9:00 PM IST = 15:30Z -> after closing
    const afterClosing = new Date('2026-12-25T15:30:00.000Z');
    expect(getClinicSessionInfo(afterClosing)).toEqual({
      in_session: false,
      current_session: null,
      phase: 'after_closing',
      next_session_label_en: 'Tomorrow at 10:00 AM',
      next_session_label_hi: 'कल सुबह 10:00 बजे',
    });
  });
});
