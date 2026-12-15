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

  it('comes back to the 31st after a short month', () => {
    const monthly = { unit: 'month', every: 1 } as const;
    const dues = ['2026-01-31'];
    for (let i = 0; i < 5; i++) {
      const due = dues.at(-1)!;
      dues.push(nextDueDate(due, monthly, due, dues.at(-2)));
    }
    expect(dues).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
    ]);
    // A chosen 28th stays the 28th, and the 30th doesn't become the 31st
    expect(nextDueDate('2026-02-28', monthly, '2026-02-28', '2026-01-28')).toBe('2026-03-28');
    expect(nextDueDate('2026-02-28', monthly, '2026-02-28', '2026-01-30')).toBe('2026-03-30');
    expect(nextDueDate('2026-02-28', monthly, '2026-02-28')).toBe('2026-03-28');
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
