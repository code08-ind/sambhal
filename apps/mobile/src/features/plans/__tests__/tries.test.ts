import { profiles, vaults } from '@/db/schema';
import { claim_events } from '@/db/schema';
import { usePlan } from '@/features/plans/model';
import { leftOf, usedOf } from '@/features/plans/tries';
import { deleteRow, saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';

jest.mock('@/db/client', () => ({ db: {} }));

const at = { created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' };
function seeded() {
  const db = memoryDb();
  db.insert(profiles)
    .values({ id: 'me', display_name: 'Me', ...at })
    .run();
  db.insert(vaults)
    .values([
      { id: 'own', kind: 'personal', name: 'Mine', owner_id: 'me', ...at },
      { id: 'fam', kind: 'family', name: 'Theirs', owner_id: 'papa', ...at },
    ])
    .run();
  return db;
}
const item = (id: string, vault_id: string, more = {}) => ({
  id,
  vault_id,
  name: id,
  category: 'other',
  source: 'voice',
  ...more,
});

afterEach(() => usePlan.setState({ status: null }));

test("voice: a deleted one was a try too, and a family's are not mine", () => {
  const db = seeded();
  saveRow(db, 'items', item('a', 'own'));
  saveRow(db, 'items', item('b', 'own'));
  saveRow(db, 'items', item('typed', 'own', { source: 'manual' }));
  saveRow(db, 'items', item('c', 'fam'));
  deleteRow(db, 'items', 'b');
  expect(usedOf(db, 'voice')).toBe(2);
  expect(leftOf(db, 'voice')).toBe(3);
});

test('kits: one for each claim, however often it was sent; a call is not a kit', () => {
  const db = seeded();
  const sent = (id: string, claim_id: string, channel: string, status = 'open') =>
    saveRow(db, 'claim_events', { id, vault_id: 'own', claim_id, status, channel });
  sent('1', 'x', 'pdf');
  sent('2', 'x', 'whatsapp');
  sent('3', 'y', 'call');
  sent('4', 'z', 'email', 'rejected'); // a complaint about a refusal
  expect(db.select().from(claim_events).all()).toHaveLength(4);
  expect(leftOf(db, 'kits')).toBe(1);
  sent('5', 'y', 'email');
  expect(leftOf(db, 'kits')).toBe(0);
});

test('renewals: done and not coming again makes room; one extra-private thing', () => {
  const db = seeded();
  const add = (id: string, more = {}) =>
    saveRow(db, 'renewals', {
      id,
      vault_id: 'own',
      kind: 'other',
      title: id,
      due_on: '2027-01-01',
      ...more,
    });
  add('once');
  add('done', { last_done_on: '2026-12-01' });
  add('yearly', { repeat_unit: 'year', repeat_every: 1, last_done_on: '2026-12-01' });
  expect(leftOf(db, 'renewals')).toBe(3);
  saveRow(db, 'items', item('p', 'own', { source: 'manual', sealed: 'pending' }));
  expect(leftOf(db, 'privateItems')).toBe(0);
});

test('a paid plan has nothing to count', () => {
  usePlan.setState({ status: { plan: 'plus' } as never });
  expect(leftOf(seeded(), 'voice')).toBeNull();
});
