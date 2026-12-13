import { describe, expect, it } from 'vitest';
import { daysBetween, localToday } from './dates';

describe('daysBetween', () => {
  // The example data in the designs: today is 5 Dec 2026
  it('LG washer warranty to 27 Nov 2028 has 723 days left (2028 is a leap year)', () => {
    expect(daysBetween('2026-12-05', '2028-11-27')).toBe(723);
  });

  it('counts days within the same month', () => {
    expect(daysBetween('2026-12-05', '2026-12-25')).toBe(20);
  });

  it('is 0 on the last day and negative after it', () => {
    expect(daysBetween('2026-12-05', '2026-12-05')).toBe(0);
    expect(daysBetween('2026-12-06', '2026-12-05')).toBe(-1);
  });

  it('rejects dates that do not exist', () => {
    expect(() => daysBetween('2026-12-05', '2027-02-29')).toThrow('Not a real date');
    expect(() => daysBetween('5 Dec 2026', '2027-01-01')).toThrow('YYYY-MM-DD');
  });
});

describe('localToday', () => {
  it('uses the local calendar date', () => {
    expect(localToday(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
  });
});
