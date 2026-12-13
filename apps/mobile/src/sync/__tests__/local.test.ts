import { eq } from 'drizzle-orm';
import { items, outbox } from '@/db/schema';
import { deleteRow, pendingCount, saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';

const vault = '10000000-0000-0000-0000-000000000001';
const at = (iso: string) => () => new Date(iso);

describe('local writes', () => {
  it('saves on the phone and queues one outbox entry per row', () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: vault, name: 'Fridge' }, at('2026-12-05T09:00:00Z'));
    saveRow(db, 'items', { id: 'a', room: 'Kitchen' }, at('2026-12-05T09:05:00Z'));

    const row = db.select().from(items).where(eq(items.id, 'a')).get()!;
    expect(row).toMatchObject({ name: 'Fridge', room: 'Kitchen', server_seq: 0 });
    expect(row.created_at).toBe('2026-12-05T09:00:00.000Z');
    expect(row.updated_at).toBe('2026-12-05T09:05:00.000Z');

    const entries = db.select().from(outbox).all();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      table_name: 'items',
      row_id: 'a',
      op: 'upsert',
      base_seq: 0,
      rev: 2,
    });
  });

  it('drops a row the server never had when it is deleted', () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: vault, name: 'Fridge' });
    deleteRow(db, 'items', 'a');
    expect(pendingCount(db)).toBe(0);
    expect(db.select().from(items).where(eq(items.id, 'a')).get()?.deleted_at).toBeTruthy();
  });

  it('queues a delete for a synced row, and a later edit does not undo it', () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: vault, name: 'Fridge' });
    db.update(items).set({ server_seq: 40 }).where(eq(items.id, 'a')).run();
    db.delete(outbox).run(); // as if it had synced

    deleteRow(db, 'items', 'a');
    saveRow(db, 'items', { id: 'a', notes: 'edited after delete' });
    expect(db.select().from(outbox).get()).toMatchObject({ op: 'delete', base_seq: 40 });
  });
});
