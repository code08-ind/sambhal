// What somebody on the free plan has used of what it gives (FREE in packages/shared/src/plans.ts). Counted
// from their own synced things, so it is right offline, and a new phone or a reinstall doesn't start again.
import { FREE } from '@sambhal/shared';
import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { useMemo } from 'react';
import { useDataVersion } from '@/data/changes';
import { db as phoneDb } from '@/db/client';
import { claim_events, items, renewals, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { paid, usePlan } from './model';

export type Limited = 'renewals' | 'voice' | 'kits' | 'privateItems';

/** Only in the person's own vaults: a family's things are on its owner's plan */
const mine = (vault: SQLiteColumn) => sql`${vault} not in (
  select ${vaults.id} from ${vaults} where ${vaults.kind} = 'family' and ${vaults.owner_id} not in (
    select p.owner_id from ${vaults} p where p.kind = 'personal'))`;

export function usedOf(db: Db, what: Limited): number {
  const n = sql<number>`count(*)`;
  switch (what) {
    case 'renewals': // done ones that don't come again have made room
      return db
        .select({ n })
        .from(renewals)
        .where(
          and(
            isNull(renewals.deleted_at),
            or(isNotNull(renewals.repeat_unit), isNull(renewals.last_done_on)),
            mine(renewals.vault_id),
          ),
        )
        .get()!.n;
    case 'voice': // a deleted one was a try too
      return db
        .select({ n })
        .from(items)
        .where(and(eq(items.source, 'voice'), mine(items.vault_id)))
        .get()!.n;
    case 'kits': // one for each claim, however often it was sent. A complaint about a refusal isn't a kit.
      return db
        .select({ n: sql<number>`count(distinct ${claim_events.claim_id})` })
        .from(claim_events)
        .where(
          and(
            inArray(claim_events.channel, ['pdf', 'whatsapp', 'email']),
            ne(claim_events.status, 'rejected'),
            mine(claim_events.vault_id),
          ),
        )
        .get()!.n;
    case 'privateItems':
      return db
        .select({ n })
        .from(items)
        .where(and(isNull(items.deleted_at), isNotNull(items.sealed)))
        .get()!.n;
  }
}

/** How many are left. Null: a paid plan, so there is nothing to count. */
export const leftOf = (db: Db, what: Limited): number | null =>
  paid(usePlan.getState().status) ? null : Math.max(0, FREE[what] - usedOf(db, what));

export function useLeft(what: Limited): number | null {
  const version = useDataVersion((s) => s.version);
  const onPlan = usePlan((s) => paid(s.status));
  return useMemo(
    () => (onPlan ? null : Math.max(0, FREE[what] - usedOf(phoneDb, what))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [what, version, onPlan],
  );
}
