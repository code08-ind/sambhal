import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  coverageEnd,
  daysBetween,
  localToday,
  windowEnd,
  monthsLeft,
} from './dates';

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

describe('adding to dates', () => {
  it('adds and subtracts days across months and leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('adds months, keeping the day or using the month end', () => {
    expect(addMonths('2026-11-28', 24)).toBe('2028-11-28');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-12-15', -12)).toBe('2025-12-15');
  });

  it('ends a coverage the day before the anniversary, as on the designs', () => {
    expect(coverageEnd('2026-11-28', 24)).toBe('2028-11-27'); // LG washing machine
    expect(coverageEnd('2026-11-28', 120)).toBe('2036-11-27'); // motor, 10 years
    // The Add coverage design says 3,644; it is 3,645 (leap days in 2028, 2032 and 2036)
    expect(daysBetween('2026-12-05', coverageEnd('2026-11-28', 120))).toBe(3645);
  });

  it('closes a return window N days after the start, as on the designs', () => {
    expect(windowEnd('2026-11-30', 7)).toBe('2026-12-07'); // Add coverage - Return window
    expect(daysBetween('2026-12-05', windowEnd('2026-11-30', 7))).toBe(2);
  });
});

describe('monthsLeft', () => {
  it('counts whole months, across short ones', () => {
    expect(monthsLeft('2025-12-05', '2027-08-08')).toBe(20);
    expect(monthsLeft('2025-12-05', '2027-08-04')).toBe(19);
    expect(monthsLeft('2026-01-31', '2026-02-28')).toBe(1); // the month's last day
    expect(monthsLeft('2026-12-05', '2026-12-30')).toBe(0);
    expect(monthsLeft('2026-12-05', '2024-01-01')).toBe(0);
  });
});
