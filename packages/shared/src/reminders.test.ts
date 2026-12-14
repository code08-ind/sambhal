import { describe, expect, it } from 'vitest';
import {
  cleanOffsets,
  coverageGroup,
  fireTime,
  inQuietHours,
  planReminders,
  readReminderSettings,
  renewalGroup,
  localStamp,
  fromStamp,
} from './reminders';

describe('reminder defaults', () => {
  it('uses the PRD timings when nothing is saved', () => {
    const s = readReminderSettings({}, '21:00:00', '08:00:00');
    expect(s.offsets.warranty).toEqual([30, 7, 1]);
    expect(s.offsets.return_window).toEqual([2, 0]);
    expect(s.offsets.insurance).toEqual([15, 3, 0]);
    expect(s).toMatchObject({
      time: '09:00',
      quietStart: '21:00',
      quietEnd: '08:00',
      family: true,
    });
  });

  it('keeps saved choices and ignores bad ones', () => {
    const s = readReminderSettings(
      {
        offsets: { warranty: [1, 30, 30, -2, 2.5, 400], insurance: 'x' },
        time: '07:30',
        family: false,
      },
      null,
      'junk',
    );
    expect(s.offsets.warranty).toEqual([30, 1]);
    expect(s.offsets.insurance).toEqual([15, 3, 0]);
    expect(s).toMatchObject({
      time: '07:30',
      quietStart: '21:00',
      quietEnd: '08:00',
      family: false,
    });
  });

  it('allows an empty list (reminders off for that kind)', () => {
    expect(cleanOffsets([])).toEqual([]);
    expect(cleanOffsets(null)).toBeNull();
  });

  it('groups coverages and renewals', () => {
    expect(coverageGroup('extended_warranty')).toBe('warranty');
    expect(coverageGroup('return_window')).toBe('return_window');
    expect(renewalGroup('puc')).toBe('insurance');
    expect(renewalGroup('subscription')).toBe('other_renewal');
  });
});

describe('quiet hours', () => {
  it('handles a window over midnight', () => {
    expect(inQuietHours('22:00', '21:00', '08:00')).toBe(true);
    expect(inQuietHours('07:59', '21:00', '08:00')).toBe(true);
    expect(inQuietHours('08:00', '21:00', '08:00')).toBe(false);
    expect(inQuietHours('09:00', '21:00', '08:00')).toBe(false);
  });

  it('handles a window in the day, and none', () => {
    expect(inQuietHours('14:00', '13:00', '15:00')).toBe(true);
    expect(inQuietHours('15:00', '13:00', '15:00')).toBe(false);
    expect(inQuietHours('10:00', '10:00', '10:00')).toBe(false);
  });

  it('moves a reminder out of quiet hours without changing its day', () => {
    expect(fireTime('09:00', '21:00', '08:00')).toBe('09:00');
    expect(fireTime('06:30', '21:00', '08:00')).toBe('08:00');
    expect(fireTime('22:30', '21:00', '08:00')).toBe('20:00');
    expect(fireTime('14:00', '13:00', '15:00')).toBe('15:00');
  });
});

describe('planReminders', () => {
  const s = { time: '09:00', quietStart: '21:00', quietEnd: '08:00' };

  it('plans car insurance due 16 Dec at 15, 3 and 0 days (designs, today 5 Dec)', () => {
    expect(planReminders('2026-12-16', [15, 3, 0], s, '2026-12-05T10:00')).toEqual([
      { offset: 3, at: '2026-12-13T09:00' },
      { offset: 0, at: '2026-12-16T09:00' },
    ]);
  });

  it('keeps one still to come today', () => {
    expect(planReminders('2026-12-07', [2, 0], s, '2026-12-05T08:30')).toEqual([
      { offset: 2, at: '2026-12-05T09:00' },
      { offset: 0, at: '2026-12-07T09:00' },
    ]);
  });

  it('round-trips local stamps', () => {
    expect(localStamp(fromStamp('2026-12-16T09:00'))).toBe('2026-12-16T09:00');
  });
});
