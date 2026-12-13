import { sql } from 'drizzle-orm';
import * as schema from './schema';
import type { Db } from './types';

/**
 * Removes everything the signed-in user had on this phone (on sign-out). Their data stays in their
 * account. Search entries go with the items through the delete trigger.
 */
export function clearLocalData(db: Db): void {
  db.transaction((tx) => {
    for (const table of [
      schema.claim_events,
      schema.claims,
      schema.service_events,
      schema.coverages,
      schema.renewals,
      schema.documents,
      schema.items,
      schema.vault_members,
      schema.vaults,
      schema.profiles,
      schema.outbox,
      schema.sync_issues,
      schema.sync_state,
      schema.local_files,
      schema.scheduled_notifications,
    ]) {
      tx.delete(table).run();
    }
    tx.run(sql`delete from search_index`);
  });
}
