// What's coming up (Home, Calendar; FR-ORG-3): every coverage end of an item in use and every
// renewal due, as dated entries with how urgent they are.
import { daysBetween } from '@sambhal/shared';
import type { Db } from '@/db/types';
import { listItems, type ItemSummary } from '@/features/items/model';
import { listRenewals, type RenewalNow } from '@/features/renewals/model';
import { isNull } from 'drizzle-orm';
import { coverages } from '@/db/schema';

export type Urgency = 'urgent' | 'soon' | 'later' | 'past';

export interface AgendaEntry {
  key: string;
  date: string;
  daysLeft: number;
  urgency: Urgency;
  kind: 'return' | 'coverage' | 'renewal';
  /** For coverages: the item; for renewals: the renewal */
  item: ItemSummary | null;
  renewal: RenewalNow | null;
  coverageKind: string | null;
  partName: string | null;
  url: string;
}

/** Red within 2 days or late, amber within 30, green after */
export function urgencyOf(daysLeft: number): Urgency {
  if (daysLeft < 0) return 'past';
  if (daysLeft <= 2) return 'urgent';
  if (daysLeft <= 30) return 'soon';
  return 'later';
}

export function agenda(db: Db, today: string): AgendaEntry[] {
  const active = listItems(db, today).filter((i) => !i.inactive);
  const byId = new Map(active.map((i) => [i.id, i]));
  const out: AgendaEntry[] = [];
  const covs = db.select().from(coverages).where(isNull(coverages.deleted_at)).all();
  for (const c of covs) {
    const item = byId.get(c.item_id);
    if (!item) continue;
    const daysLeft = daysBetween(today, c.ends_on);
    out.push({
      key: `c:${c.id}`,
      date: c.ends_on,
      daysLeft,
      urgency: urgencyOf(daysLeft),
      kind: c.kind === 'return_window' ? 'return' : 'coverage',
      item,
      renewal: null,
      coverageKind: c.kind,
      partName: c.part_name,
      url: `/items/${item.id}`,
    });
  }
  for (const r of listRenewals(db, today)) {
    if (r.state === 'done' || r.itemInactive) continue;
    out.push({
      key: `r:${r.id}`,
      date: r.due_on,
      daysLeft: r.daysLeft,
      // A late renewal still needs doing: as urgent as one due today
      urgency: r.daysLeft < 0 ? 'urgent' : urgencyOf(r.daysLeft),
      kind: 'renewal',
      item: null,
      renewal: r,
      coverageKind: null,
      partName: null,
      url: `/renewals/${r.id}`,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/**
 * Needs attention on Home: return windows and warranties ending within 30 days, and renewals due
 * within 30 days or late, most pressing first.
 */
export function needsAttention(list: readonly AgendaEntry[]): AgendaEntry[] {
  return list
    .filter((e) => (e.kind === 'renewal' ? e.daysLeft <= 30 : e.daysLeft >= 0 && e.daysLeft <= 30))
    .sort((a, b) => a.daysLeft - b.daysLeft || a.key.localeCompare(b.key));
}

/** Home's hero and tiles */
export interface HomeSummary {
  protectedCount: number;
  totalValue: number;
  expiringSoon: number;
}

export function homeSummary(items: readonly ItemSummary[]): HomeSummary {
  const active = items.filter((i) => !i.inactive);
  // A return window alone isn't protection: count items with a live warranty, AMC or insurance
  const covered = active.filter(
    (i) => i.lead && i.lead.status !== 'expired' && i.lead.kind !== 'return_window',
  );
  return {
    protectedCount: covered.length,
    totalValue: active.reduce((sum, i) => sum + (i.price_paise ?? 0), 0),
    expiringSoon: covered.filter((i) => i.lead?.status === 'expiring').length,
  };
}

/** Entries per day for a date range (the week strip and calendar dots) */
export function countByDay(list: readonly AgendaEntry[]): Map<string, AgendaEntry[]> {
  const m = new Map<string, AgendaEntry[]>();
  for (const e of list) m.set(e.date, [...(m.get(e.date) ?? []), e]);
  return m;
}

/** The most urgent colour of a day's entries */
export function dayUrgency(list: readonly AgendaEntry[]): Urgency | null {
  const order: Urgency[] = ['urgent', 'past', 'soon', 'later'];
  for (const u of order) if (list.some((e) => e.urgency === u)) return u;
  return null;
}
