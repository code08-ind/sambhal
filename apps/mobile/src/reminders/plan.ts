// Which local notifications this phone should have (FR-REM-1, 2, 3, 5): one per reminder offset of
// every live coverage and renewal, plus snoozes, soonest first. Pure: reads the database, returns
// a list; the scheduler (notifications/scheduler.ts) makes the phone match it.
import {
  coverageGroup,
  daysBetween,
  formatDate,
  formatMoney,
  planReminders,
  type ReminderSettings,
  renewalGroup,
} from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import { and, eq, gte, isNull } from 'drizzle-orm';
import { coverages, items } from '@/db/schema';
import type { Db } from '@/db/types';
import { listRenewals, renewalVerb } from '@/features/renewals/model';
import { remindsUser } from '@/features/family/model';
import { type SourceTable, sourceKey } from './snoozes';

/** iOS keeps at most 64 scheduled notifications per app; stay under it on every phone */
export const MAX_SCHEDULED = 60;

export interface WantedReminder {
  /** Stable id: 'renewals:<id>:<offset>' (offset -1 = snooze) */
  id: string;
  source_table: SourceTable;
  source_id: string;
  offset: number;
  /** Local 'YYYY-MM-DDTHH:MM' */
  at: string;
  title: string;
  body: string;
  /** Screen to open on tap */
  url: string;
  /** Notification buttons: renewals get Mark renewed / Remind tomorrow */
  category: 'renewal' | 'coverage';
}

export interface PlanInput {
  /** Whose phone this is: family reminders go only to the people chosen (FR-FAM-4) */
  userId?: string | null;

  settings: ReminderSettings;
  /** Local 'YYYY-MM-DDTHH:MM' */
  now: string;
  t: TFunction;
  language: Language;
  /** Snoozes: 'renewals:<id>' -> stamp */
  snoozes?: Record<string, string>;
  /** At most this many; Notifications looks back at all of them */
  max?: number;
  /** Only those due by then: Notifications looks back */
  until?: string;
}

function when(t: TFunction, days: number, kind: string) {
  if (days <= 0) return t(`remind.${kind}Today`);
  if (days === 1) return t(`remind.${kind}Tomorrow`);
  return t(`remind.${kind}InDays`, { count: days });
}

export function wantedReminders(db: Db, input: PlanInput): WantedReminder[] {
  const { settings, now, t, language, snoozes = {}, until } = input;
  const forMe = remindsUser(db, input.userId ?? null);
  const today = now.slice(0, 10);
  type Words = Omit<WantedReminder, 'id' | 'offset' | 'at' | 'title'> & {
    title: (days: number) => string;
  };
  // Dates and amounts are slow to write out, and with 500 things there are thousands of reminders: the
  // words are made at the end, only for the ones that are returned
  const out: { id: string; offset: number; at: string; days: number; words: () => Words }[] = [];
  const sources = new Map<string, { words: () => Words; deadline: string }>();

  // Coverages of items still in use (not sold, given away, disposed or archived)
  const covs = db
    .select({ c: coverages, name: items.name })
    .from(coverages)
    .innerJoin(items, eq(items.id, coverages.item_id))
    .where(
      and(
        isNull(coverages.deleted_at),
        isNull(items.deleted_at),
        isNull(items.archived_at),
        eq(items.status, 'active'),
        gte(coverages.ends_on, today),
      ),
    )
    .all();
  for (const { c, name } of covs) {
    if (!forMe(c)) continue;
    const group = coverageGroup(c.kind);
    const offsets = c.reminder_offsets ?? settings.offsets[group];
    const words = (): Words => {
      const date = formatDate(c.ends_on, language);
      const isReturn = c.kind === 'return_window';
      const what =
        c.kind === 'part_warranty' && c.part_name
          ? t('remind.partWarranty', { name, part: c.part_name })
          : t(`remind.coverage.${c.kind}`, { name });
      return {
        source_table: 'coverages',
        source_id: c.id,
        url: `/items/${c.item_id}`,
        category: 'coverage',
        body: isReturn ? t('remind.returnBody', { date }) : t('remind.coverageBody', { date }),
        title: (days) =>
          isReturn
            ? `${when(t, days, 'returnCloses')} · ${name}`
            : `${what} ${when(t, days, 'ends')}`,
      };
    };
    sources.set(sourceKey('coverages', c.id), { words, deadline: c.ends_on });
    for (const p of planReminders(c.ends_on, offsets, settings, now)) {
      out.push({
        id: `coverages:${c.id}:${p.offset}`,
        offset: p.offset,
        at: p.at,
        days: p.offset,
        words,
      });
    }
  }

  // Renewals not finished (a one-time renewal that's done has none)
  for (const r of listRenewals(db, today)) {
    if (r.state === 'done' || r.itemInactive || !forMe(r)) continue;
    const offsets = r.reminder_offsets ?? settings.offsets[renewalGroup(r.kind)];
    const words = (): Words => {
      const verb = renewalVerb(r.kind);
      const detail = [
        r.itemName,
        r.provider,
        r.amount_paise !== null ? formatMoney(r.amount_paise) : null,
      ]
        .filter(Boolean)
        .join(' · ');
      return {
        source_table: 'renewals',
        source_id: r.id,
        url: `/renewals/${r.id}`,
        category: 'renewal',
        body: detail ? `${detail}. ${t('remind.renewalTap')}` : t('remind.renewalTap'),
        title: (days) => `${r.title} ${when(t, days, verb)}`,
      };
    };
    sources.set(sourceKey('renewals', r.id), { words, deadline: r.due_on });
    for (const p of planReminders(r.due_on, offsets, settings, now)) {
      out.push({
        id: `renewals:${r.id}:${p.offset}`,
        offset: p.offset,
        at: p.at,
        days: p.offset,
        words,
      });
    }
  }

  // Snoozes ("Remind tomorrow"), for things that still have reminders
  for (const [key, at] of Object.entries(snoozes)) {
    const source = sources.get(key);
    if (!source || at <= now) continue;
    out.push({
      id: `${key}:-1`,
      offset: -1,
      at,
      days: daysBetween(at.slice(0, 10), source.deadline),
      words: source.words,
    });
  }

  return out
    .filter((r) => !until || r.at <= until)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .slice(0, input.max ?? MAX_SCHEDULED)
    .map(({ days, words, ...r }) => {
      const w = words();
      return { ...w, ...r, title: w.title(days) };
    });
}
