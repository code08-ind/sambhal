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

function fromDayNumber(n: number): string {
  const d = new Date(n * MS_PER_DAY);
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${m}-${day}`;
}

/** `date` plus `days` (negative to go back) */
export function addDays(date: string, days: number): string {
  return fromDayNumber(dayNumber(date) + days);
}

/**
 * `date` plus whole months. A day that doesn't exist in the target month becomes that month's last
 * day (31 Jan + 1 month = 28 or 29 Feb).
 */
export function addMonths(date: string, months: number): string {
  dayNumber(date); // validates
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const ty = Math.floor(total / 12);
  const tm = total % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return fromDayNumber(Date.UTC(ty, tm, Math.min(d, lastDay)) / MS_PER_DAY);
}

/**
 * Last covered day of a coverage that lasts `months` from `startsOn`: the day before the same date
 * `months` later (a 2-year warranty bought 28 Nov 2026 is covered until 27 Nov 2028).
 */
export function coverageEnd(startsOn: string, months: number): string {
  return addDays(addMonths(startsOn, months), -1);
}

/**
 * Last day to return something within `days` days of `startsOn` (purchase or delivery): delivered
 * 30 Nov with a 7-day window, the window closes on 7 Dec, as stores and the designs count it.
 */
export function windowEnd(startsOn: string, days: number): string {
  return addDays(startsOn, days);
}

/** Whole months from `today` to `end`: 5 Dec 2025 to 8 Aug 2027 is 20. Never negative. */
export function monthsLeft(today: string, end: string): number {
  if (end <= today) return 0;
  const [y1, m1] = today.split('-').map(Number) as [number, number];
  const [y2, m2] = end.split('-').map(Number) as [number, number];
  const months = (y2 - y1) * 12 + (m2 - m1);
  return addMonths(today, months) > end ? months - 1 : months;
}

/** Days of the month's grid, Monday first; null pads the first week */
export function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const pad = (new Date(`${first}T12:00:00`).getDay() + 6) % 7;
  const days: (string | null)[] = Array.from({ length: pad }, () => null);
  for (let d = first; d.slice(0, 7) === month; d = addDays(d, 1)) days.push(d);
  while (days.length % 7) days.push(null);
  return days;
}
