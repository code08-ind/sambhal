// What the list of extra-private things shows for each one (ListScreen.tsx)
import { daysBetween } from '@sambhal/shared';
import { and, inArray, isNull } from 'drizzle-orm';
import { renewals } from '@/db/schema';
import type { Db } from '@/db/types';
import { type Category, listItems } from '@/features/items/model';

export interface PrivateThing {
  id: string;
  name: string;
  category: Category;
  status: string;
  archived_at: string | null;
  /** Sold, given away, disposed of or archived */
  inactive: boolean;
  /** Its next date: a renewal that is due or cover that ends. The last one gone by if none is ahead. */
  next: { kind: 'due' | 'ends'; on: string; daysLeft: number } | null;
}

/** The private things this phone can read, soonest first, and how many it can't (no key yet) */
export function privateThings(db: Db, today: string): { open: PrivateThing[]; locked: number } {
  const all = listItems(db, today).filter((i) => i.sealed !== null);
  const readable = all.filter((i) => !i.locked);
  const due = readable.length
    ? db
        .select({ item: renewals.item_id, on: renewals.due_on })
        .from(renewals)
        .where(
          and(
            isNull(renewals.deleted_at),
            inArray(
              renewals.item_id,
              readable.map((i) => i.id),
            ),
          ),
        )
        .all()
    : [];
  const open = readable.map((i): PrivateThing => {
    const dates = [
      ...due.filter((r) => r.item === i.id).map((r) => ({ kind: 'due' as const, on: r.on })),
      ...(i.lead ? [{ kind: 'ends' as const, on: i.lead.ends_on }] : []),
    ]
      .map((d) => ({ ...d, daysLeft: daysBetween(today, d.on) }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
    return {
      id: i.id,
      name: i.name,
      category: i.category,
      status: i.status,
      archived_at: i.archived_at,
      inactive: i.inactive,
      next: dates.find((d) => d.daysLeft >= 0) ?? dates.at(-1) ?? null,
    };
  });
  const rank = (p: PrivateThing) => (p.inactive ? 3 : !p.next ? 2 : p.next.daysLeft < 0 ? 1 : 0);
  open.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.next && b.next ? a.next.on.localeCompare(b.next.on) : 0) ||
      a.name.localeCompare(b.name),
  );
  return { open, locked: all.length - readable.length };
}
