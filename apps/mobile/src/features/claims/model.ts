// Claims (MVP step 5; FR-CLM-1 to 5): open a claim on an item's warranty, record how the kit was
// sent, and track it (open, technician visited, resolved, rejected). Each change is also a
// claim event, so the timeline on Claim status can show when and how.
import { track } from '@/lib/track';
import { claimCoverageOf, daysBetween, localDay } from '@sambhal/shared';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import { claim_events, claims, items } from '@/db/schema';
import type { Db } from '@/db/types';
import { type CoverageNow, type ItemDetail } from '@/features/items/model';
import { newId } from '@/sync/ids';
import { saveRow } from '@/sync/local';

const dayOf = (iso: string | undefined) => (iso ? localDay(iso) : null);

export type Claim = typeof claims.$inferSelect;
export type ClaimEvent = typeof claim_events.$inferSelect;
export type ClaimStatus = Claim['status'];
export type ClaimChannel = NonNullable<ClaimEvent['channel']>;

/** The coverage a claim is made on, and whether it is still live */
export const claimCoverage = (
  detail: ItemDetail,
): { coverage: CoverageNow | null; live: boolean } => claimCoverageOf(detail.coverages);

/** "1 year 8 months" style gap, in whole months, between two dates */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number];
  return Math.max(0, (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0));
}

export function openClaim(
  db: Db,
  item: { id: string; vault_id: string },
  coverageId: string | null,
  faultText: string,
  today: string,
  makeId: () => string = newId,
): string {
  const id = makeId();
  saveRow(db, 'claims', {
    id,
    vault_id: item.vault_id,
    item_id: item.id,
    coverage_id: coverageId,
    status: 'open',
    fault_text: faultText.trim().slice(0, 2000) || null,
    opened_on: today,
  });
  saveRow(db, 'claim_events', {
    id: makeId(),
    vault_id: item.vault_id,
    claim_id: id,
    status: 'open',
    channel: null,
    note: null,
  });
  track('claim_started', {});
  dataChanged();
  return id;
}

/** The kit went out by WhatsApp, email, a call or a shared PDF */
export function recordSent(
  db: Db,
  claim: Pick<Claim, 'id' | 'vault_id'>,
  channel: ClaimChannel,
  makeId: () => string = newId,
  /** 'rejected': a complaint about a refusal, not the claim itself */
  status: 'open' | 'rejected' = 'open',
  note: string | null = null,
): void {
  saveRow(db, 'claim_events', {
    id: makeId(),
    vault_id: claim.vault_id,
    claim_id: claim.id,
    status,
    channel,
    note,
  });
  track('claim_kit_shared', { channel });
  dataChanged();
}

/** A step in the claim (Add update / Mark resolved), with an optional note and complaint number */
export function addClaimUpdate(
  db: Db,
  claim: Pick<Claim, 'id' | 'vault_id' | 'status'>,
  update: { status: ClaimStatus; note?: string | null; ticket_no?: string | null },
  today: string,
  makeId: () => string = newId,
): void {
  const closed = ['resolved', 'rejected', 'cancelled'].includes(update.status);
  const note = update.note?.trim() ? update.note.trim().slice(0, 1000) : null;
  saveRow(db, 'claims', {
    id: claim.id,
    status: update.status,
    // A note on a closed claim keeps the day it closed (the refusal date shows on "What you can do")
    ...(closed && update.status === claim.status ? {} : { closed_on: closed ? today : null }),
    ...(update.ticket_no !== undefined ? { ticket_no: update.ticket_no?.trim() || null } : {}),
  });
  if (update.status !== claim.status || note) {
    saveRow(db, 'claim_events', {
      id: makeId(),
      vault_id: claim.vault_id,
      claim_id: claim.id,
      status: update.status,
      channel: null,
      note,
    });
  }
  dataChanged();
}

export function setTicket(db: Db, claimId: string, ticket: string): void {
  saveRow(db, 'claims', { id: claimId, ticket_no: ticket.trim() || null });
  dataChanged();
}

export interface ClaimDetail {
  claim: Claim;
  events: ClaimEvent[];
  item: {
    id: string;
    name: string;
    model: string | null;
    category: string;
    brand: string | null;
  } | null;
}

export function getClaim(db: Db, id: string): ClaimDetail | null {
  const claim = db
    .select()
    .from(claims)
    .where(and(eq(claims.id, id), isNull(claims.deleted_at)))
    .get();
  if (!claim) return null;
  const events = db
    .select()
    .from(claim_events)
    .where(and(eq(claim_events.claim_id, id), isNull(claim_events.deleted_at)))
    .orderBy(asc(claim_events.created_at))
    .all();
  const item =
    db
      .select({
        id: items.id,
        name: items.name,
        model: items.model,
        category: items.category,
        brand: items.brand,
      })
      .from(items)
      .where(eq(items.id, claim.item_id))
      .get() ?? null;
  return { claim, events, item };
}

/** Claims on an item, newest first */
export function claimsForItem(db: Db, itemId: string): Claim[] {
  return db
    .select()
    .from(claims)
    .where(and(eq(claims.item_id, itemId), isNull(claims.deleted_at)))
    .orderBy(desc(claims.opened_on), desc(claims.created_at))
    .all();
}

export const isOpen = (c: Pick<Claim, 'status'>) =>
  c.status === 'open' || c.status === 'technician_visited';

/** Timeline rows for Claim status (Designs/Claim Tracking) */
export interface TimelineStep {
  key: 'sent' | 'technician_visited' | 'resolved' | 'rejected';
  state: 'done' | 'current' | 'todo';
  /** When it happened ('YYYY-MM-DD') */
  date: string | null;
  channel: ClaimChannel | null;
}

export function timeline(d: ClaimDetail): TimelineStep[] {
  const { claim, events } = d;
  const sent = events.find((e) => e.channel && e.status === 'open') ?? null;
  const at = (s: ClaimStatus) => dayOf(events.find((e) => e.status === s)?.created_at);
  const visited = at('technician_visited');
  const status = claim.status;
  return [
    {
      key: 'sent',
      state: 'done',
      date: dayOf(sent?.created_at) ?? claim.opened_on,
      channel: sent?.channel ?? null,
    },
    {
      key: 'technician_visited',
      state: visited || status === 'resolved' ? 'done' : status === 'open' ? 'current' : 'todo',
      date: visited,
      channel: null,
    },
    {
      key: 'resolved',
      state: status === 'resolved' ? 'done' : status === 'technician_visited' ? 'current' : 'todo',
      date: status === 'resolved' ? (claim.closed_on ?? at('resolved')) : null,
      channel: null,
    },
    {
      key: 'rejected',
      state: status === 'rejected' ? 'done' : 'todo',
      date: status === 'rejected' ? (claim.closed_on ?? at('rejected')) : null,
      channel: null,
    },
  ];
}

/** Days since the claim was opened (for "Follow up" wording) */
export const claimAge = (c: Pick<Claim, 'opened_on'>, today: string) =>
  daysBetween(c.opened_on, today);
