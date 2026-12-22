import { outbox, sync_state } from '@/db/schema';
import type { Db } from '@/db/types';

const DAY_MS = 24 * 60 * 60_000;

/** When this phone last had a full sync, and whether changes have waited too long (useBackedUp) */
export function backedUp(from: Db, failing: boolean, now = Date.now()) {
  const last = from.select({ at: sync_state.last_pull_at }).from(sync_state).get()?.at ?? null;
  const oldest = from
    .select({ at: outbox.created_at })
    .from(outbox)
    .orderBy(outbox.created_at)
    .limit(1)
    .get()?.at;
  const old = (at: string | null | undefined) => !!at && now - new Date(at).getTime() > DAY_MS;
  // A change can wait for something else (the key to private things): only a failing sync is news
  return { last, stale: old(oldest) && (failing || last === null || old(last)) };
}
