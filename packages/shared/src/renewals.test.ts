import { describe, expect, it } from 'vitest';
import { nextDueDate, readHistory, shiftByRepeat } from './renewals';

describe('repeat rules', () => {
  it('moves by days, months and years', () => {
    expect(shiftByRepeat('2026-12-16', { unit: 'year', every: 1 })).toBe('2027-12-16');
    expect(shiftByRepeat('2026-12-16', { unit: 'month', every: 6 })).toBe('2027-06-16');
    expect(shiftByRepeat('2026-12-16', { unit: 'day', every: 90 })).toBe('2027-03-16');
    expect(shiftByRepeat('2026-12-16', { unit: 'year', every: 1 }, -1)).toBe('2025-12-16');
  });

  it('keeps the last day of a short month', () => {
    expect(shiftByRepeat('2027-01-31', { unit: 'month', every: 1 })).toBe('2027-02-28');
    expect(shiftByRepeat('2028-02-29', { unit: 'year', every: 1 })).toBe('2029-02-28');
  });

  it('next due is one period on when renewed on time', () => {
    expect(nextDueDate('2026-12-16', { unit: 'year', every: 1 }, '2026-12-10')).toBe('2027-12-16');
    expect(nextDueDate('2026-12-16', { unit: 'year', every: 1 }, '2026-12-16')).toBe('2027-12-16');
  });

  it('skips periods already past when renewed late', () => {
    expect(nextDueDate('2026-09-20', { unit: 'month', every: 1 }, '2026-12-05')).toBe('2026-12-20');
  });
});

describe('readHistory', () => {
  it('keeps good entries, newest first', () => {
    expect(
      readHistory([
        { done_on: '2024-12-10', due_on: '2024-12-16', amount_paise: 1_250_000 },
        { done_on: 'bad', due_on: '2025-12-16', amount_paise: null },
        { done_on: '2025-12-16', due_on: '2025-12-16', amount_paise: 1_390_000, extra: 1 },
      ]),
    ).toEqual([
      { done_on: '2025-12-16', due_on: '2025-12-16', amount_paise: 1_390_000 },
      { done_on: '2024-12-10', due_on: '2024-12-16', amount_paise: 1_250_000 },
    ]);
    expect(readHistory('x')).toEqual([]);
  });
});
