// What a waiting change started from (02_DB_DESIGN.md section 7): the fields changed on this phone, as
// they were before. The server uses it to keep other people's changes to the other fields.
import { and, eq } from 'drizzle-orm';
import { sync_issues } from '@/db/schema';
import type { Db } from '@/db/types';

type Row = Record<string, unknown>;
/** Null: send the whole row (new rows, and changes queued before the app kept this) */
export type Base = Row | null;

/** Set by the app or the server on every save, never by the user */
const KEPT_BY_SYNC = new Set([
  'id',
  'vault_id',
  'created_at',
  'created_by',
  'updated_at',
  'updated_by',
  'deleted_at',
  'server_seq',
]);

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The fields `after` changes, with their values in `before`. Undefined means "not touched". */
export function changedFrom(before: Row, after: Row): Row {
  const base: Row = {};
  for (const [k, v] of Object.entries(after)) {
    if (!KEPT_BY_SYNC.has(k) && v !== undefined && !same(before[k], v)) base[k] = before[k] ?? null;
  }
  return base;
}

/** An older base wins: it is what the server had before any of the waiting edits */
export const addToBase = (older: Base, changed: Row): Base => older && { ...changed, ...older };

/** The base of a change the server refused. Undefined when nothing was refused. */
export function refusedBase(
  db: Pick<Db, 'select'>,
  table: string,
  id: string,
): { base: Base } | undefined {
  return db
    .select({ base: sync_issues.base })
    .from(sync_issues)
    .where(
      and(
        eq(sync_issues.table_name, table),
        eq(sync_issues.row_id, id),
        eq(sync_issues.kind, 'rejected'),
      ),
    )
    .get();
}
