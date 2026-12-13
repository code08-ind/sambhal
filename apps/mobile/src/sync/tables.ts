import { getTableColumns } from 'drizzle-orm';
import * as schema from '@/db/schema';

/** Tables that sync with the server, by their server name */
export const syncedTables = {
  profiles: schema.profiles,
  vaults: schema.vaults,
  vault_members: schema.vault_members,
  items: schema.items,
  documents: schema.documents,
  coverages: schema.coverages,
  renewals: schema.renewals,
  service_events: schema.service_events,
  claims: schema.claims,
  claim_events: schema.claim_events,
} as const;
export type SyncedTableName = keyof typeof syncedTables;

/** Tables the device may change (03_API_DESIGN.md section 4.1); the rest are read-only on the device */
export const pushableTables = [
  'profiles',
  'items',
  'documents',
  'coverages',
  'renewals',
  'service_events',
  'claims',
  'claim_events',
] as const satisfies readonly SyncedTableName[];
export type PushableTableName = (typeof pushableTables)[number];

/** Tables whose rows belong to a vault (removed with the vault) */
export const vaultScopedTables = [
  'vault_members',
  'items',
  'documents',
  'coverages',
  'renewals',
  'service_events',
  'claims',
  'claim_events',
] as const satisfies readonly SyncedTableName[];

export function isSyncedTable(name: string): name is SyncedTableName {
  return Object.hasOwn(syncedTables, name);
}

/** Keeps only the columns the device table has (the server may add columns before the app does) */
export function pickColumns(
  table: SyncedTableName,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of Object.keys(getTableColumns(syncedTables[table]))) {
    if (name in row) out[name] = row[name];
  }
  return out;
}
