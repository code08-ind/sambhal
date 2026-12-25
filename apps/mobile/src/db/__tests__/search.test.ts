import { eq } from 'drizzle-orm';
import { items } from '@/db/schema';
import { searchItemIds, toFtsQuery } from '@/db/search';
import { deleteRow, saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';

const vault = '10000000-0000-0000-0000-000000000001';

describe('offline search (FTS5)', () => {
  const db = memoryDb();
  saveRow(db, 'items', {
    id: 'a',
    vault_id: vault,
    name: 'LG washing machine',
    brand: 'LG',
    store_name: 'Croma',
  });
  saveRow(db, 'items', {
    id: 'b',
    vault_id: vault,
    name: 'सैमसंग फ़्रिज',
    brand: 'Samsung',
    serial_no: 'RT28C3',
  });
  saveRow(db, 'items', { id: 'c', vault_id: vault, name: 'boAt Airdopes' });

  it('finds items by the start of any word', () => {
    expect(searchItemIds(db, 'wash')).toEqual(['a']);
    expect(searchItemIds(db, 'lg wash')).toEqual(['a']);
    expect(searchItemIds(db, 'croma')).toEqual(['a']);
    expect(searchItemIds(db, 'rt28')).toEqual(['b']);
  });

  it('finds Hindi names by prefix', () => {
    expect(searchItemIds(db, 'फ्रि')).toEqual(['b']);
    expect(searchItemIds(db, 'सैमसंग')).toEqual(['b']);
  });

  it('ignores case and stray punctuation, and treats quotes as text', () => {
    expect(searchItemIds(db, 'BOAT')).toEqual(['c']);
    expect(searchItemIds(db, '  "air  ')).toEqual(['c']);
    expect(searchItemIds(db, '***')).toEqual([]);
    expect(toFtsQuery('a"b')).toBe('"a"* "b"*');
    // FTS5 operators typed by the user are searched as plain words, never run as syntax
    expect(() => searchItemIds(db, 'NEAR(lg OR -wash) AND col:x')).not.toThrow();
  });

  it('follows edits and deletes', () => {
    saveRow(db, 'items', { id: 'c', name: 'boAt Rockerz' });
    expect(searchItemIds(db, 'airdopes')).toEqual([]);
    expect(searchItemIds(db, 'rockerz')).toEqual(['c']);
    deleteRow(db, 'items', 'c');
    expect(searchItemIds(db, 'rockerz')).toEqual([]);
    expect(db.select().from(items).where(eq(items.id, 'c')).get()?.deleted_at).toBeTruthy();
  });
});
