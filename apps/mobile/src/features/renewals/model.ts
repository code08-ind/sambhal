// Renewals on the phone (MVP step 4; FR-REN-1 to 4): PUC, insurance, servicing, AMC, subscriptions
// and ID documents, with repeat rules and a history of past renewals. Reads are synchronous
// queries; writes go through saveRow / deleteRow so they sync, then signal screens to re-read.
import {
  addDays,
  daysBetween,
  localDay,
  nextDueDate,
  readHistory,
  type Repeat,
  type RenewalDone,
  type RenewalKind,
  shiftByRepeat,
} from '@sambhal/shared';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import { documents, items, renewals } from '@/db/schema';
import type { Db } from '@/db/types';
import { leavesPrivate, papersReadable } from '@/features/private/store';
import { newId } from '@/sync/ids';
import { deleteRow, saveRow } from '@/sync/local';

export type Renewal = typeof renewals.$inferSelect;

/** Kinds in the order of the Add renewal grid */
export const renewalKinds: readonly RenewalKind[] = [
  'vehicle_insurance',
  'puc',
  'health_insurance',
  'servicing',
  'amc',
  'subscription',
  'id_document',
  'other',
];

/** Today's state: overdue (past due, not renewed), due (within 30 days), later */
/** What a renewal does on its day, in Home's words and in reminders */
export const renewalVerb = (kind: string): 'expires' | 'due' | 'renews' =>
  kind === 'id_document'
    ? 'expires'
    : kind === 'servicing' || kind === 'other' // "Follow up LG claim" too
      ? 'due'
      : 'renews';

export type RenewalState = 'overdue' | 'due' | 'later' | 'done';

export interface RenewalNow extends Renewal {
  repeat: Repeat | null;
  /** Days from today to the due date; negative when overdue */
  daysLeft: number;
  state: RenewalState;
  history: RenewalDone[];
  /** Name of the linked item, if any */
  itemName: string | null;
  /** Second line for the item ("MH 12 AB 3456"): its serial or model */
  itemDetail: string | null;
  /** Its item is sold, given away, disposed or archived: no reminders, like its warranties (FR-ITEM-7) */
  itemInactive: boolean;
}

export const DUE_SOON_DAYS = 30;

export function repeatOf(r: Pick<Renewal, 'repeat_unit' | 'repeat_every'>): Repeat | null {
  return r.repeat_unit && r.repeat_every ? { unit: r.repeat_unit, every: r.repeat_every } : null;
}

/** A one-time renewal that has been done is finished: no reminders, listed under Done */
export const isFinished = (r: Pick<Renewal, 'repeat_unit' | 'last_done_on'>) =>
  !r.repeat_unit && r.last_done_on !== null;

type LinkedItem = Pick<
  typeof items.$inferSelect,
  'name' | 'serial_no' | 'model' | 'status' | 'archived_at'
>;

function withToday(r: Renewal, today: string, item: LinkedItem | undefined): RenewalNow {
  const daysLeft = daysBetween(today, r.due_on);
  const state: RenewalState = isFinished(r)
    ? 'done'
    : daysLeft < 0
      ? 'overdue'
      : daysLeft <= DUE_SOON_DAYS
        ? 'due'
        : 'later';
  return {
    ...r,
    repeat: repeatOf(r),
    daysLeft,
    state,
    history: readHistory(r.history),
    itemName: item?.name ?? null,
    itemDetail: item ? (item.serial_no ?? item.model) : null,
    itemInactive: !!item && (item.status !== 'active' || item.archived_at !== null),
  };
}

function itemsById(db: Db, ids: string[]) {
  if (!ids.length) return new Map<string, LinkedItem>();
  const rows = db
    .select({
      id: items.id,
      name: items.name,
      serial_no: items.serial_no,
      model: items.model,
      status: items.status,
      archived_at: items.archived_at,
    })
    .from(items)
    .where(and(inArray(items.id, ids), isNull(items.deleted_at)))
    .all();
  return new Map(rows.map((r) => [r.id, r]));
}

/** All renewals on the phone, soonest due first */
export function listRenewals(db: Db, today: string): RenewalNow[] {
  const rows = db
    .select()
    .from(renewals)
    .where(isNull(renewals.deleted_at))
    .orderBy(asc(renewals.due_on))
    .all();
  const linked = itemsById(db, [
    ...new Set(rows.map((r) => r.item_id).filter((id): id is string => !!id)),
  ]);
  return rows.map((r) => withToday(r, today, r.item_id ? linked.get(r.item_id) : undefined));
}

export function getRenewal(db: Db, id: string, today: string): RenewalNow | null {
  const r = db
    .select()
    .from(renewals)
    .where(and(eq(renewals.id, id), isNull(renewals.deleted_at)))
    .get();
  if (!r) return null;
  return withToday(r, today, r.item_id ? itemsById(db, [r.item_id]).get(r.item_id) : undefined);
}

/** Renewals for one item (Item Detail) */
export function renewalsForItem(db: Db, itemId: string, today: string): RenewalNow[] {
  return listRenewals(db, today).filter((r) => r.item_id === itemId);
}

// The Renewals list ----------------------------------------------------------------------------

export type RenewalTab = 'upcoming' | 'all' | 'done';

export function renewalsForTab(list: readonly RenewalNow[], tab: RenewalTab): RenewalNow[] {
  if (tab === 'all') return [...list];
  if (tab === 'upcoming') return list.filter((r) => r.state !== 'done');
  return list
    .filter((r) => r.last_done_on !== null)
    .sort((a, b) => (b.last_done_on ?? '').localeCompare(a.last_done_on ?? ''));
}

export interface RenewalGroup {
  /** 'YYYY-MM' for a month, 'later' beyond the next months, 'done' on the Done tab */
  key: string;
  renewals: RenewalNow[];
}

/** Months shown one by one before "Later" (this month and the next five) */
export const MONTHS_AHEAD = 6;

/**
 * Groups by due month (Designs/Renewals): overdue ones go into this month's group, anything due
 * from the seventh month on is "Later".
 */
export function groupRenewals(list: readonly RenewalNow[], today: string): RenewalGroup[] {
  const thisMonth = today.slice(0, 7);
  const [y, m] = thisMonth.split('-').map(Number) as [number, number];
  const lastIndex = y * 12 + (m - 1) + MONTHS_AHEAD - 1;
  const groups = new Map<string, RenewalNow[]>();
  for (const r of list) {
    const month = r.due_on.slice(0, 7);
    const [ry, rm] = month.split('-').map(Number) as [number, number];
    const key = month < thisMonth ? thisMonth : ry * 12 + (rm - 1) > lastIndex ? 'later' : month;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const keys = [...groups.keys()].sort((a, b) =>
    a === 'later' ? 1 : b === 'later' ? -1 : a.localeCompare(b),
  );
  return keys.map((key) => ({ key, renewals: groups.get(key) ?? [] }));
}

/**
 * Renewals due this month that aren't done (Home's "Renewals due" tile). Every kind on the
 * Renewals list counts, services included (decided 14 Dec 2026, Designs/README "Still to handle").
 */
export function dueThisMonth(list: readonly RenewalNow[], today: string): RenewalNow[] {
  const month = today.slice(0, 7);
  return list.filter((r) => r.state !== 'done' && r.due_on.slice(0, 7) <= month);
}

/** Share of the current period already gone, 0 to 1 (the bar on Renewal Detail) */
export function elapsedShare(r: RenewalNow, today: string): number {
  const start = r.repeat
    ? shiftByRepeat(r.due_on, r.repeat, -1)
    : (r.last_done_on ?? localDay(r.created_at));
  const total = daysBetween(start, r.due_on);
  if (total <= 0) return r.daysLeft <= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, daysBetween(start, today) / total));
}

// Writes -----------------------------------------------------------------------------------------

export interface RenewalFields {
  kind: RenewalKind;
  title: string;
  item_id?: string | null;
  provider?: string | null;
  reference_no?: string | null;
  amount_paise?: number | null;
  due_on: string;
  repeat: Repeat | null;
  /** Days before the due date; null = the user's defaults for this kind */
  reminder_offsets?: number[] | null;
  notes?: string | null;
}

const tidy = (s: string | null | undefined) => (s?.trim() ? s.trim().slice(0, 200) : null);

function clean(f: RenewalFields) {
  const title = f.title.trim();
  if (!title) throw new Error('A renewal needs a name');
  if (
    f.repeat &&
    (!Number.isInteger(f.repeat.every) || f.repeat.every < 1 || f.repeat.every > 120)
  ) {
    throw new Error('Repeat must be every 1 to 120 days, months or years');
  }
  return {
    kind: f.kind,
    title: title.slice(0, 120),
    item_id: f.item_id ?? null,
    provider: tidy(f.provider),
    reference_no: tidy(f.reference_no),
    amount_paise: f.amount_paise ?? null,
    due_on: f.due_on,
    repeat_unit: f.repeat?.unit ?? null,
    repeat_every: f.repeat?.every ?? null,
    reminder_offsets: f.reminder_offsets ?? null,
    notes: f.notes?.trim().slice(0, 2000) || null,
  };
}

export function createRenewal(
  db: Db,
  vaultId: string,
  fields: RenewalFields,
  makeId: () => string = newId,
): string {
  const id = makeId();
  saveRow(db, 'renewals', { id, vault_id: vaultId, history: [], ...clean(fields) });
  dataChanged();
  return id;
}

/** One taken off an extra-private thing is readable again, with its papers (the form asks first) */
export function updateRenewal(db: Db, id: string, fields: RenewalFields): void {
  const readable = leavesPrivate(db, id, fields.item_id ?? null);
  saveRow(db, 'renewals', { id, ...clean(fields), ...(readable && { sealed: null }) });
  if (readable) papersReadable(db, id);
  dataChanged();
}

/** Changes only the reminder timing (Reminder timing sheet) */
export function setRenewalReminders(db: Db, id: string, offsets: number[] | null): void {
  saveRow(db, 'renewals', { id, reminder_offsets: offsets });
  dataChanged();
}

/**
 * Mark as renewed (FR-REN-3): records the day and amount in the history, and moves a repeating
 * renewal to its next due date. A one-time renewal is then finished. Returns the next due date.
 */
export function markRenewed(
  db: Db,
  r: Pick<Renewal, 'id' | 'due_on' | 'repeat_unit' | 'repeat_every' | 'history'>,
  doneOn: string,
  amountPaise: number | null,
): string | null {
  const repeat = repeatOf(r);
  const entry: RenewalDone = { done_on: doneOn, due_on: r.due_on, amount_paise: amountPaise };
  const history = [entry, ...readHistory(r.history)].slice(0, 200);
  const next = repeat
    ? nextDueDate(r.due_on, repeat, doneOn, readHistory(r.history)[0]?.due_on)
    : null;
  saveRow(db, 'renewals', {
    id: r.id,
    last_done_on: doneOn,
    history,
    ...(next ? { due_on: next } : {}),
    ...(amountPaise !== null ? { amount_paise: amountPaise } : {}),
  });
  dataChanged();
  return next;
}

/** Undo the last "Mark as renewed" (from the toast). `amountBefore`: the amount it had until then. */
export function undoRenewed(db: Db, id: string, amountBefore: number | null): void {
  const r = db.select().from(renewals).where(eq(renewals.id, id)).get();
  if (!r) return;
  const [last, ...rest] = readHistory(r.history);
  if (!last) return;
  saveRow(db, 'renewals', {
    id,
    due_on: last.due_on,
    amount_paise: amountBefore,
    history: rest,
    last_done_on: rest[0]?.done_on ?? null,
  });
  dataChanged();
}

/** Deletes the renewal and its documents (they sync as deletes) */
export function deleteRenewal(db: Db, id: string): void {
  const docs = db
    .select({ id: documents.id })
    .from(documents)
    .where(and(eq(documents.renewal_id, id), isNull(documents.deleted_at)))
    .all();
  for (const d of docs) deleteRow(db, 'documents', d.id);
  deleteRow(db, 'renewals', id);
  dataChanged();
}

/** Tomorrow, for "Remind tomorrow" / Snooze */
export const tomorrow = (today: string) => addDays(today, 1);
