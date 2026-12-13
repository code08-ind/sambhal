import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type * as schema from './schema';

/** The device database: expo-sqlite in the app, better-sqlite3 in tests. Both are synchronous. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the run-result type differs per driver
export type Db = BaseSQLiteDatabase<'sync', any, typeof schema>;
