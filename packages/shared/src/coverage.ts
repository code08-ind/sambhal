// Coverage status and the Coverage Bars meter (06_DESIGN_DOC.md section 5.6). Same rule as the
// database function coverage_status (02_DB_DESIGN.md section 4.3).
import { daysBetween } from './dates';

export type CoverageStatus = 'covered' | 'expiring' | 'expired';

/** Expired after the end date, expiring within 30 days of it, otherwise covered */
export function coverageStatus(endsOn: string, today: string): CoverageStatus {
  const left = daysBetween(today, endsOn);
  if (left < 0) return 'expired';
  if (left <= 30) return 'expiring';
  return 'covered';
}

/** Share of the coverage period still to come, 0 to 1 */
export function remainingShare(startsOn: string, endsOn: string, today: string): number {
  const total = daysBetween(startsOn, endsOn);
  if (total <= 0) return daysBetween(today, endsOn) >= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, daysBetween(today, endsOn) / total));
}

/** Filled bars out of `count` (20 on detail, 10 in lists), rounded up so any time left shows a bar */
export function filledBars(share: number, count: number): number {
  return Math.min(count, Math.max(0, Math.ceil(share * count)));
}
