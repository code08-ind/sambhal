// Reminder timing (FR-REM-1, 2, 5): default days-before per kind of deadline, the user's own
// defaults saved on the profile (`profiles.reminder_defaults`), and when each reminder fires,
// moved out of quiet hours. Notifications themselves are scheduled on the phone (FR-REM-3).
import { addDays } from './dates';
import type { RenewalKind } from './ownedTypes';

/** Groups that share default timing (Settings - Reminders shows one card each) */
export type ReminderGroup = 'warranty' | 'return_window' | 'insurance' | 'other_renewal';
export const reminderGroups: readonly ReminderGroup[] = [
  'warranty',
  'return_window',
  'insurance',
  'other_renewal',
];

export type CoverageKindName =
  'warranty' | 'extended_warranty' | 'part_warranty' | 'return_window' | 'amc' | 'insurance';

/** FR-REM-1. "Other renewals" (servicing, subscriptions, ID documents) isn't in the PRD: 7 and 1 days. */
export const defaultOffsets: Readonly<Record<ReminderGroup, readonly number[]>> = {
  warranty: [30, 7, 1],
  return_window: [2, 0],
  insurance: [15, 3, 0],
  other_renewal: [7, 1],
};

/** Rows offered on the Reminder timing sheet, before any custom ones */
export const offsetChoices: Readonly<Record<ReminderGroup, readonly number[]>> = {
  warranty: [30, 15, 7, 1, 0],
  return_window: [7, 3, 2, 1, 0],
  insurance: [30, 15, 7, 3, 1, 0],
  other_renewal: [30, 15, 7, 3, 1, 0],
};

/** Longest custom "days before" allowed (a year) */
export const MAX_OFFSET = 365;

export function coverageGroup(kind: CoverageKindName): ReminderGroup {
  if (kind === 'return_window') return 'return_window';
  if (kind === 'insurance') return 'insurance';
  return 'warranty';
}

export function renewalGroup(kind: RenewalKind): ReminderGroup {
  return kind === 'vehicle_insurance' || kind === 'health_insurance' || kind === 'puc'
    ? 'insurance'
    : 'other_renewal';
}

export interface ReminderSettings {
  offsets: Record<ReminderGroup, number[]>;
  /** Time of day reminders fire, 'HH:MM' */
  time: string;
  /** Quiet hours, 'HH:MM' (default 21:00 to 08:00, FR-REM-5) */
  quietStart: string;
  quietEnd: string;
  /** Also notify family members who follow an item (sent by the server, FR-REM-4) */
  family: boolean;
}

export const DEFAULT_TIME = '09:00';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)/;

/** 'HH:MM' or 'HH:MM:SS' -> 'HH:MM', or the fallback when it isn't a time */
export function cleanTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const m = HHMM.exec(value);
  return m ? `${m[1]}:${m[2]}` : fallback;
}

/** Whole days before, each once, largest first; drops anything that isn't 0 to MAX_OFFSET */
export function cleanOffsets(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const ok = value.filter(
    (v): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_OFFSET,
  );
  return [...new Set(ok)].sort((a, b) => b - a);
}

/**
 * Reads the profile's saved choices (possibly written by a newer app: unknown keys are ignored,
 * bad values fall back to the defaults).
 */
export function readReminderSettings(
  defaults: Record<string, unknown> | null | undefined,
  quietStart?: string | null,
  quietEnd?: string | null,
): ReminderSettings {
  const d = defaults ?? {};
  const saved = (d.offsets ?? {}) as Record<string, unknown>;
  const offsets = {} as Record<ReminderGroup, number[]>;
  for (const g of reminderGroups) offsets[g] = cleanOffsets(saved[g]) ?? [...defaultOffsets[g]];
  return {
    offsets,
    time: cleanTime(d.time, DEFAULT_TIME),
    quietStart: cleanTime(quietStart, '21:00'),
    quietEnd: cleanTime(quietEnd, '08:00'),
    family: d.family !== false,
  };
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};
const asTime = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** True when `time` falls in quiet hours (which may run past midnight) */
export function inQuietHours(time: string, quietStart: string, quietEnd: string): boolean {
  const t = minutes(time);
  const s = minutes(quietStart);
  const e = minutes(quietEnd);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}

/**
 * The time a reminder fires on its day, moved out of quiet hours without changing the day: a time
 * in the night's late part moves to just before quiet hours start (so "on the day" stays on the
 * day), one in the early-morning part moves to when quiet hours end.
 */
export function fireTime(time: string, quietStart: string, quietEnd: string): string {
  if (!inQuietHours(time, quietStart, quietEnd)) return time;
  const t = minutes(time);
  const s = minutes(quietStart);
  const e = minutes(quietEnd);
  const lateEvening = s > e && t >= s;
  return lateEvening ? asTime(Math.max(0, s - 60)) : asTime(e);
}

export interface PlannedReminder {
  /** Days before the deadline (0 = on the day) */
  offset: number;
  /** Local date and time it fires, 'YYYY-MM-DDTHH:MM' */
  at: string;
}

/**
 * When each reminder for a deadline fires, soonest first, leaving out any already past `now`
 * (a local 'YYYY-MM-DDTHH:MM').
 */
export function planReminders(
  deadline: string,
  offsets: readonly number[],
  settings: Pick<ReminderSettings, 'time' | 'quietStart' | 'quietEnd'>,
  now: string,
): PlannedReminder[] {
  const time = fireTime(settings.time, settings.quietStart, settings.quietEnd);
  return [...new Set(offsets)]
    .map((offset) => ({ offset, at: `${addDays(deadline, -offset)}T${time}` }))
    .filter((r) => r.at > now)
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Local 'YYYY-MM-DDTHH:MM' for a Date (the phone's clock) */
export function localStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Local 'YYYY-MM-DDTHH:MM' -> Date on the phone's clock */
export function fromStamp(stamp: string): Date {
  const [date, time] = stamp.split('T') as [string, string];
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [h, min] = time.split(':').map(Number) as [number, number];
  return new Date(y, m - 1, d, h, min);
}

/** The day a timestamp falls on for the user: 00:30 in India is still the day before in UTC */
export const localDay = (iso: string): string => localStamp(new Date(iso)).slice(0, 10);
