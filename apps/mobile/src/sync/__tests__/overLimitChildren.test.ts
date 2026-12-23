import { coverages, items, sync_issues, vaults } from '@/db/schema';
import { memoryDb } from '@/test/memoryDb';
import { rejectedRows } from '../rejected';

it("does not call an unbacked thing's warranty a failed change", () => {
  const db = memoryDb();
  const stamp = { created_at: 'x', updated_at: 'x' };
  db.insert(vaults)
    .values({ id: 'v', kind: 'personal', name: 'Me', owner_id: 'u', ...stamp })
    .run();
  for (const id of ['over', 'fine']) {
    db.insert(items)
      .values({ id, vault_id: 'v', name: id, ...stamp } as never)
      .run();
    db.insert(coverages)
      .values({
        id: `${id}-warranty`,
        vault_id: 'v',
        item_id: id,
        kind: 'warranty',
        starts_on: '2026-01-01',
        ends_on: '2027-01-01',
        ...stamp,
      } as never)
      .run();
  }
  const issue = (table_name: string, row_id: string, code: string) =>
    db
      .insert(sync_issues)
      .values({ table_name, row_id, kind: 'rejected', code, created_at: 'x' } as never)
      .run();
  issue('items', 'over', 'plan_required');
  issue('coverages', 'over-warranty', 'validation_failed');
  issue('coverages', 'fine-warranty', 'validation_failed');
  expect(rejectedRows(db).map((r) => r.id)).toEqual(['fine-warranty']);
});
