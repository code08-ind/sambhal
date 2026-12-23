// Renewal repeat rules (FR-REN-2, FR-REN-3): every N days, months or years, or one time.
import { addDays, addMonths } from './dates';
import type { Translate } from './items';
import type { RenewalKind } from './ownedTypes';

export type RepeatUnit = 'day' | 'month' | 'year';
export interface Repeat {
  unit: RepeatUnit;
  every: number;
}

/** `due` moved by `times` periods (negative to go back) */
export function shiftByRepeat(due: string, r: Repeat, times = 1): string {
  const n = r.every * times;
  if (r.unit === 'day') return addDays(due, n);
  return addMonths(due, r.unit === 'year' ? n * 12 : n);
}

/**
 * The next due date after marking a renewal done on `today`: one period after the current due
 * date, and further while that is still today or earlier (renewing a monthly bill three months
 * late doesn't leave it overdue). A bill due on the 31st comes due on 28 Feb and then on 31 Mar
 * again: `previousDue` (the due date before this one) tells a short month from a chosen 28th.
 */
export function nextDueDate(due: string, r: Repeat, today: string, previousDue?: string): string {
  const day = (d: string) => Number(d.slice(8));
  const monthEnd = day(addDays(due, 1)) === 1;
  const anchor =
    r.unit !== 'day' && monthEnd && previousDue ? Math.max(day(due), day(previousDue)) : day(due);
  for (let i = 1; i < 10_000; i++) {
    let next = shiftByRepeat(due, r, i);
    while (r.unit !== 'day' && day(next) < anchor && day(addDays(next, 1)) !== 1) {
      next = addDays(next, 1);
    }
    if (next > today) return next;
  }
  return shiftByRepeat(due, r);
}

/** Usual repeat for a new renewal of each kind (null = one time) */
export const defaultRepeat: Readonly<Record<RenewalKind, Repeat | null>> = {
  vehicle_insurance: { unit: 'year', every: 1 },
  health_insurance: { unit: 'year', every: 1 },
  puc: { unit: 'month', every: 6 },
  servicing: { unit: 'month', every: 6 },
  amc: { unit: 'year', every: 1 },
  subscription: { unit: 'month', every: 1 },
  id_document: null,
  other: null,
};

export const MAX_REPEAT = 120;

/** One entry of a renewal's history (renewals.history) */
export interface RenewalDone {
  /** Day it was marked done */
  done_on: string;
  /** The due date it was for */
  due_on: string;
  amount_paise: number | null;
}

/** Reads renewals.history, keeping only well-formed entries, newest first */
export function readHistory(value: unknown): RenewalDone[] {
  if (!Array.isArray(value)) return [];
  const date = /^\d{4}-\d{2}-\d{2}$/;
  return value
    .filter(
      (v): v is RenewalDone =>
        !!v &&
        typeof v === 'object' &&
        date.test((v as RenewalDone).done_on) &&
        date.test((v as RenewalDone).due_on) &&
        ((v as RenewalDone).amount_paise === null ||
          Number.isInteger((v as RenewalDone).amount_paise)),
    )
    .map((v) => ({ done_on: v.done_on, due_on: v.due_on, amount_paise: v.amount_paise }))
    .sort((a, b) => b.done_on.localeCompare(a.done_on));
}

export type Urgency = 'urgent' | 'soon' | 'later' | 'past';

/** Red within 2 days or late, amber within 30, green after */
export function urgencyOf(daysLeft: number): Urgency {
  if (daysLeft < 0) return 'past';
  if (daysLeft <= 2) return 'urgent';
  if (daysLeft <= 30) return 'soon';
  return 'later';
}

/** "monthly", "every 6 months", "every year", "one time" */
export function repeatText(repeat: Repeat | null, t: Translate): string {
  if (!repeat) return t('repeat.oneTime');
  const key =
    repeat.unit === 'day' ? 'everyDay' : repeat.unit === 'month' ? 'everyMonth' : 'everyYear';
  return t(`repeat.${key}`, { count: repeat.every });
}
