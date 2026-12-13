import { sql } from 'drizzle-orm';
import { items, outbox } from '@/db/schema';
import { clearLocalData } from '@/db/reset';
import { searchItemIds } from '@/db/search';
import { saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';

it('sign-out clears every table on the phone, search included', () => {
  const db = memoryDb();
  saveRow(db, 'items', { id: 'a', vault_id: 'v', name: 'LG washing machine' });
  expect(searchItemIds(db, 'wash')).toEqual(['a']);

  clearLocalData(db);
  expect(db.select().from(items).all()).toHaveLength(0);
  expect(db.select().from(outbox).all()).toHaveLength(0);
  expect(db.all(sql`select * from search_index`)).toHaveLength(0);
});
