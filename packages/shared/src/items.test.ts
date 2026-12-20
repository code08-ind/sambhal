import { describe, expect, it } from 'vitest';
import { type Translate, warrantyLeft } from './items';
describe('warrantyLeft', () => {
  const t = ((key: string, v?: Record<string, unknown>) =>
    `${key}${v ? `(${Object.values(v).join()})` : ''}`) as Translate;
  const left = (ends_on: string, daysLeft: number, long?: boolean) =>
    warrantyLeft({ ends_on, daysLeft }, '2026-12-05', t, long);
  it('counts whole months, then days, then the last day', () => {
    expect(left('2028-08-04', 608)).toBe('handover.left(claim.years(1) claim.months(8))');
    expect(left('2027-12-04', 364, true)).toBe('shareLink.left(claim.years(1))');
    expect(left('2026-12-25', 20)).toBe('status.daysLeft(20)');
    expect(left('2026-12-25', 20, true)).toBe('shareLink.daysLeft(20)');
    expect(left('2026-12-05', 0, true)).toBe('status.lastDay');
  });
});
