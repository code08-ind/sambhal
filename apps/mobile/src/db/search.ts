import { sql } from 'drizzle-orm';
import type { Db } from './types';

/**
 * Turns what the user typed into an FTS5 prefix query: every word must match the start of a word
 * ("lg wash" finds "LG washing machine"; "फ्रि" finds "फ़्रिज").
 */
export function toFtsQuery(input: string): string | null {
  const words = input
    .normalize('NFC')
    .split(/[\s,.;:!?()[\]{}"'*^+-]+/u)
    .filter((w) => w.length > 0);
  if (words.length === 0) return null;
  return words.map((w) => `"${w.replaceAll('"', '""')}"*`).join(' ');
}

/** Ids of live items matching the query, best match first */
export function searchItemIds(db: Db, input: string, limit = 50): string[] {
  const query = toFtsQuery(input);
  if (!query) return [];
  const rows = db.all<{ item_id: string }>(
    sql`select item_id from search_index where search_index match ${query} order by rank limit ${limit}`,
  );
  return rows.map((r) => r.item_id);
}
