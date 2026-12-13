// Calendar-date maths for coverages and renewals.
// Dates are plain 'YYYY-MM-DD' strings in the user's local calendar (India has one time zone),
// so a warranty ending on 27 Nov 2028 ends on that date wherever the phone's clock is.

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** Days since 1970-01-01 for a 'YYYY-MM-DD' date, using UTC so daylight saving never shifts it */
function dayNumber(date: string): number {
  const m = DATE.exec(date);
  if (!m) throw new Error(`Expected a date as YYYY-MM-DD, got "${date}"`);
  const [, y, mo, d] = m.map(Number) as [number, number, number, number];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new Error(`Not a real date: "${date}"`);
  }
  return ms / MS_PER_DAY;
}

/** Whole days from `today` to `end`; negative once `end` has passed */
export function daysBetween(today: string, end: string): number {
  return dayNumber(end) - dayNumber(today);
}

/** Today's date in the phone's local calendar, as 'YYYY-MM-DD' (never toISOString, which is UTC) */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
