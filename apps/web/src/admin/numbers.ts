// What the panel works out from what the database sent
import { formatDate, formatTime } from '@sambhal/shared';
import type { Lang } from '@/site';

export type Metrics = Record<string, Record<string, number>>;

export interface Numbers {
  day: string;
  last: Record<string, number>;
  /** The last 7 days added up */
  week: (name: string) => number;
  active: { day: string; count: number }[];
}

export function numbers(metrics: Metrics): Numbers | null {
  const days = Object.keys(metrics).sort();
  const day = days.at(-1);
  if (!day) return null;
  return {
    day,
    last: metrics[day] ?? {},
    week: (name) => days.slice(-7).reduce((sum, d) => sum + (metrics[d]?.[name] ?? 0), 0),
    active: days.map((d) => ({ day: d, count: metrics[d]?.active_1_day ?? 0 })),
  };
}

/** The top of a chart: a round number at or above the highest value, that halves to a whole one */
export function chartTop(highest: number): number {
  for (let ten = 1; ; ten *= 10) {
    for (const step of [2, 4, 6, 10]) if (step * ten >= highest) return step * ten;
  }
}

/** For a spreadsheet: every cell quoted, and none that it would run as a formula */
export const csv = (rows: readonly (readonly string[])[]) =>
  rows
    .map((r) => r.map((c) => `"${(/^[=+\-@\t\r]/.test(c) ? `'${c}` : c).replaceAll('"', '""')}"`))
    .map((r) => r.join(','))
    .join('\r\n');

const india = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** A moment as India's clock shows it: ['2026-12-05', '09:12'] */
export function inIndia(at: string | Date): [string, string] {
  const p = Object.fromEntries(india.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return [`${p.year}-${p.month}-${p.day}`, `${p.hour}:${p.minute}`];
}

export const dayOf = (at: string, lang: Lang) => formatDate(inIndia(at)[0], lang);
export const timeOf = (at: string, lang: Lang) => formatTime(inIndia(at)[1], lang);

/** What a "date and time" box holds, and back. The team works by India's clock, wherever they are. */
export const toBox = (at: Date) => inIndia(at).join('T');
export const fromBox = (box: string): string | null => {
  const at = new Date(`${box}:00+05:30`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
};

export interface Centre {
  id: number;
  brand: string;
  city: string | null;
  name: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  url: string | null;
  verified_at: string | null;
}

/** Numbers change: after half a year somebody should look again */
export function centreState(c: Pick<Centre, 'verified_at'>, today: string) {
  if (!c.verified_at) return 'never';
  const days = (Date.parse(today) - Date.parse(c.verified_at)) / 86_400_000;
  return days > 180 ? 'old' : 'fresh';
}
