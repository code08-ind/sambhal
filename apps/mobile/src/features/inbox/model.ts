// Notifications (Designs/Notifications): the last 30 days, made from what is on the phone. Reminders
// whose time has come, bills forwarded and still to review, and what the family added.
import { addDays, localStamp, type ReminderSettings } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import { and, eq, gte, isNull, ne } from 'drizzle-orm';
import type { TFunction } from 'i18next';
import { coverages, items, renewals } from '@/db/schema';
import type { Db } from '@/db/types';
import type { Family } from '@/features/family/model';
import { firstName } from '@/features/family/model';
import type { ForwardedBill } from '@/features/forwarding/model';
import { type Category, type ItemSummary, listItems } from '@/features/items/model';
import { wantedReminders } from '@/reminders/plan';

export const KEPT_DAYS = 30;

export interface Notice {
  id: string;
  kind: 'return' | 'coverage' | 'renewal' | 'bill' | 'family';
  /** Local 'YYYY-MM-DDTHH:MM' */
  at: string;
  title: string;
  sub: string;
  url: string;
  item?: { name: string; category: Category };
  /** Who added it */
  who?: string;
}

export function notices(
  db: Db,
  input: {
    userId: string | null;
    settings: ReminderSettings;
    now: string;
    t: TFunction;
    language: Language;
    bills: readonly ForwardedBill[];
    family: Family | null;
    /** All things, when already read */
    things?: readonly ItemSummary[];
  },
): Notice[] {
  const { userId, now, t, bills, family } = input;
  const today = now.slice(0, 10);
  const from = `${addDays(today, -KEPT_DAYS)}T00:00`;
  const things = new Map((input.things ?? listItems(db, today)).map((i) => [i.id, i]));
  const out: Notice[] = [];

  const covers = new Map(
    db
      .select()
      .from(coverages)
      .all()
      .map((c) => [c.id, c]),
  );
  const dues = new Map(
    db
      .select()
      .from(renewals)
      .all()
      .map((r) => [r.id, r]),
  );
  for (const r of wantedReminders(db, { ...input, now: from, until: now, max: Infinity })) {
    const cover = r.source_table === 'coverages' ? covers.get(r.source_id) : undefined;
    const due = r.source_table === 'renewals' ? dues.get(r.source_id) : undefined;
    // Saved after that reminder's time: the phone never showed it
    const saved = (cover ?? due)?.created_at;
    if (saved && localStamp(new Date(saved)) > r.at) continue;
    const thing = cover ? things.get(cover.item_id) : undefined;
    out.push({
      id: r.id,
      kind: due ? 'renewal' : cover?.kind === 'return_window' ? 'return' : 'coverage',
      at: r.at,
      title: r.title,
      sub: due ? (due.provider ?? '') : (thing?.store_name ?? thing?.model ?? ''),
      url: r.url,
      item: thing ? { name: thing.name, category: thing.category } : undefined,
    });
  }

  for (const b of bills) {
    const at = localStamp(new Date(b.received_at));
    if (at < from) continue;
    out.push({
      id: `bill:${b.id}`,
      kind: 'bill',
      at,
      title: t(b.channel === 'email' ? 'inbox.fromEmail' : 'inbox.fromWhatsApp'),
      sub: t('inbox.toReview', { name: b.file_name ?? b.title ?? t('inbox.aBill') }),
      url: '/forwarded',
    });
  }

  if (family && userId) {
    const names = new Map(family.members.map((m) => [m.id, m.name]));
    const added = db
      .select()
      .from(items)
      .where(
        and(
          eq(items.vault_id, family.id),
          isNull(items.deleted_at),
          ne(items.created_by, userId),
          gte(items.created_at, addDays(today, -KEPT_DAYS)),
        ),
      )
      .all();
    for (const i of added) {
      const name = names.get(i.created_by ?? '');
      if (!name) continue;
      out.push({
        id: `family:${i.id}`,
        kind: 'family',
        at: localStamp(new Date(i.created_at)),
        title: t('inbox.familyAdded', { name: firstName(name), item: i.name }),
        sub: family.name,
        url: `/items/${i.id}`,
        who: name,
      });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export const isNew = (n: Notice, readUpTo: string | null, opened: readonly string[]) =>
  (!readUpTo || n.at > readUpTo) && !opened.includes(n.id);

export function groups(list: readonly Notice[], today: string) {
  const yesterday = addDays(today, -1);
  const of = (n: Notice) => {
    const day = n.at.slice(0, 10);
    return day >= today ? 'today' : day === yesterday ? 'yesterday' : 'earlier';
  };
  return (['today', 'yesterday', 'earlier'] as const)
    .map((key) => ({ key, list: list.filter((n) => of(n) === key) }))
    .filter((g) => g.list.length);
}
