import { describe, expect, it } from 'vitest';
import { coverageStatus, filledBars, remainingShare } from './coverage';

const today = '2026-12-05';

describe('coverage (06_DESIGN_DOC.md section 5.6 example data)', () => {
  it('LG washer: 723 of 730 days left, covered, all 20 bars filled', () => {
    expect(coverageStatus('2028-11-27', today)).toBe('covered');
    const share = remainingShare('2026-11-28', '2028-11-27', today);
    expect(Math.round(share * 100)).toBe(99);
    expect(filledBars(share, 20)).toBe(20);
  });

  it('20 days left is expiring and shows a partly filled meter', () => {
    expect(coverageStatus('2026-12-25', today)).toBe('expiring');
    const share = remainingShare('2025-12-25', '2026-12-25', today);
    expect(filledBars(share, 10)).toBe(1);
  });

  it('the boundaries', () => {
    expect(coverageStatus('2027-01-04', today)).toBe('expiring'); // 30 days
    expect(coverageStatus('2027-01-05', today)).toBe('covered'); // 31 days
    expect(coverageStatus('2026-12-05', today)).toBe('expiring'); // last day
    expect(coverageStatus('2026-12-04', today)).toBe('expired');
    expect(filledBars(0, 20)).toBe(0);
    expect(filledBars(remainingShare('2025-01-01', '2026-01-01', today), 20)).toBe(0);
  });
});
