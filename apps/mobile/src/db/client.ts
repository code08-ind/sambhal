import { drizzle } from 'drizzle-orm/expo-sqlite';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseSync } from 'expo-sqlite';
import migrations from '../../drizzle/migrations';
import * as schema from './schema';
import type { Db } from './types';

const sqlite = openDatabaseSync('sambhal.db');
sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

/** The app's database. Run `useDeviceMigrations()` once at start-up before reading from it. */
export const db: Db = drizzle(sqlite, { schema });

/** Applies bundled migrations (02_DB_DESIGN.md section 12): `{ success, error }` */
export function useDeviceMigrations() {
  return useMigrations(db as Parameters<typeof useMigrations>[0], migrations);
}
