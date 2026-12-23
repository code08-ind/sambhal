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
import { listRenewals } from '@/features/renewals/model';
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
}

function when(t: TFunction, days: number, kind: string) {
  if (days <= 0) return t(`remind.${kind}Today`);
  if (days === 1) return t(`remind.${kind}Tomorrow`);
  return t(`remind.${kind}InDays`, { count: days });
}

export function wantedReminders(db: Db, input: PlanInput): WantedReminder[] {
  const { settings, now, t, language, snoozes = {} } = input;
  const forMe = remindsUser(db, input.userId ?? null);
  const today = now.slice(0, 10);
  const out: WantedReminder[] = [];
  const texts = new Map<
    string,
    Omit<WantedReminder, 'id' | 'offset' | 'at' | 'title'> & {
      title: (days: number) => string;
      deadline: string;
    }
  >();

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
    const date = formatDate(c.ends_on, language);
    const isReturn = c.kind === 'return_window';
    const what =
      c.kind === 'part_warranty' && c.part_name
        ? t('remind.partWarranty', { name, part: c.part_name })
        : t(`remind.coverage.${c.kind}`, { name });
    const base = {
      source_table: 'coverages' as const,
      source_id: c.id,
      url: `/items/${c.item_id}`,
      category: 'coverage' as const,
      body: isReturn ? t('remind.returnBody', { date }) : t('remind.coverageBody', { date }),
      deadline: c.ends_on,
      title: (days: number) =>
        isReturn
          ? `${when(t, days, 'returnCloses')} · ${name}`
          : `${what} ${when(t, days, 'ends')}`,
    };
    texts.set(sourceKey('coverages', c.id), base);
    for (const p of planReminders(c.ends_on, offsets, settings, now)) {
      out.push({
        ...base,
        id: `coverages:${c.id}:${p.offset}`,
        offset: p.offset,
        at: p.at,
        title: base.title(p.offset),
      });
    }
  }

  // Renewals not finished (a one-time renewal that's done has none)
  for (const r of listRenewals(db, today)) {
    if (r.state === 'done' || r.itemInactive || !forMe(r)) continue;
    const offsets = r.reminder_offsets ?? settings.offsets[renewalGroup(r.kind)];
    const verb =
      r.kind === 'id_document'
        ? 'expires'
        : r.kind === 'servicing' || r.kind === 'other'
          ? 'due'
          : 'renews';
    const detail = [
      r.itemName,
      r.provider,
      r.amount_paise !== null ? formatMoney(r.amount_paise) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const base = {
      source_table: 'renewals' as const,
      source_id: r.id,
      url: `/renewals/${r.id}`,
      category: 'renewal' as const,
      body: detail ? `${detail}. ${t('remind.renewalTap')}` : t('remind.renewalTap'),
      deadline: r.due_on,
      title: (days: number) => `${r.title} ${when(t, days, verb)}`,
    };
    texts.set(sourceKey('renewals', r.id), base);
    for (const p of planReminders(r.due_on, offsets, settings, now)) {
      out.push({
        ...base,
        id: `renewals:${r.id}:${p.offset}`,
        offset: p.offset,
        at: p.at,
        title: base.title(p.offset),
      });
    }
  }

  // Snoozes ("Remind tomorrow"), for things that still have reminders
  for (const [key, at] of Object.entries(snoozes)) {
    const base = texts.get(key);
    if (!base || at <= now) continue;
    out.push({
      ...base,
      id: `${key}:-1`,
      offset: -1,
      at,
      title: base.title(daysBetween(at.slice(0, 10), base.deadline)),
    });
  }

  return out
    .map((w) => {
      const { deadline: _deadline, ...rest } = w as WantedReminder & { deadline?: string };
      return rest;
    })
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, input.max ?? MAX_SCHEDULED);
}
