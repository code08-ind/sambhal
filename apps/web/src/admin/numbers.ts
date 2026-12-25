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

export const PERIODS = ['today', '7d', '30d', '90d', 'all'] as const;
export type Period = (typeof PERIODS)[number];

/** The answer of admin_users: totals, never a row for a person */
export interface Growth {
  people: number;
  joined: number;
  joined_before: number | null;
  active: number;
  paying: number;
  things: number;
  things_before: number | null;
  came: number;
  stayed: number;
  days: { day: string; joined: number }[];
  did: Record<'all' | 'thing' | 'bill' | 'renewal' | 'claim' | 'family' | 'ai', number>;
  plans: Record<string, number>;
  versions: Record<string, number>;
  platforms: Record<string, number>;
  languages: Record<string, number>;
  modes: Record<string, number>;
}

export const percent = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0;

/** The same in words: a few of very many are not none */
export const percentText = (part: number, whole: number) =>
  part > 0 && percent(part, whole) === 0 ? '<1%' : `${percent(part, whole)}%`;

/** Bars that can be told apart: a day each up to 45 days, then weeks, the last one ending today */
export function joinedBars(days: Growth['days']): {
  weeks: boolean;
  bars: { day: string; joined: number }[];
} {
  if (days.length <= 45) return { weeks: false, bars: days };
  const bars: { day: string; joined: number }[] = [];
  for (let end = days.length; end > 0; end -= 7) {
    const week = days.slice(Math.max(0, end - 7), end);
    bars.unshift({ day: week[0]!.day, joined: week.reduce((n, d) => n + d.joined, 0) });
  }
  return { weeks: true, bars };
}

export type Insight =
  | { say: 'none' }
  | { say: 'grew' | 'fell' | 'same'; count: number; by: number }
  | { say: 'best'; day: string; count: number }
  | { say: 'noThing'; count: number }
  | { say: 'old'; percent: number; version: string };

/** What stands out, most important first. A share of a handful of people says nothing, so it is left out. */
export function insights(g: Growth): Insight[] {
  const out: Insight[] = [];
  if (!g.joined) out.push({ say: 'none' });
  else if (g.joined_before !== null) {
    const by = g.joined - g.joined_before;
    out.push({
      say: by > 0 ? 'grew' : by < 0 ? 'fell' : 'same',
      count: g.joined,
      by: Math.abs(by),
    });
  }
  const best = g.days.reduce((a, b) => (b.joined > a.joined ? b : a), { day: '', joined: 0 });
  if (g.days.filter((d) => d.joined).length > 1)
    out.push({ say: 'best', day: best.day, count: best.joined });
  if (g.did.all > g.did.thing) out.push({ say: 'noThing', count: g.did.all - g.did.thing });
  const [version, on] = Object.entries(g.versions)
    .filter(([v]) => v !== '?')
    .sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  if (version && g.active >= 10) out.push({ say: 'old', percent: percent(on, g.active), version });
  return out;
}

/**
 * What the AI cost, in dollars, at Gemini 3.5 Flash-Lite's price for a million tokens (December 2026). Change
 * it with the model in supabase/functions/_shared/ai.ts. Google's own bill is the exact one.
 */
export const aiDollars = (a: { tokens_in: number; tokens_out: number }) =>
  (a.tokens_in * 0.3 + a.tokens_out * 2.5) / 1_000_000;
