import { readReminderSettings } from '@sambhal/shared';
import { coverages, items, vaults } from '@/db/schema';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { groups, isNew, notices } from '../model';

const stamp = { created_at: '2026-01-01T00:00:00Z', updated_at: 'x' };
const seed = (created_at: string) => {
  const db = memoryDb();
  db.insert(vaults)
    .values({ id: 'v', kind: 'personal', name: 'Me', owner_id: 'me', ...stamp })
    .run();
  db.insert(items)
    .values({ id: 'i', vault_id: 'v', name: 'LG Fridge', store_name: 'Croma', ...stamp } as never)
    .run();
  db.insert(coverages)
    .values({
      id: 'c',
      vault_id: 'v',
      item_id: 'i',
      kind: 'warranty',
      starts_on: '2026-01-01',
      ends_on: '2026-12-30',
      reminder_offsets: [7, 1],
      ...stamp,
      created_at,
    } as never)
    .run();
  return db;
};
const list = (db: ReturnType<typeof seed>, now: string) =>
  notices(db, {
    userId: 'me',
    settings: readReminderSettings({}, null, null),
    now,
    t: i18n.t.bind(i18n),
    language: 'en',
    bills: [
      {
        id: 'b',
        channel: 'email',
        title: null,
        body: null,
        file_name: 'croma.pdf',
        mime_type: null,
        received_at: '2026-12-22T06:00:00Z',
      },
    ],
    family: null,
  });

it('shows the reminders whose time has come, and bills to review, newest first', () => {
  const all = list(seed(stamp.created_at), '2026-12-23T20:00');
  expect(all.map((n) => n.id)).toEqual(['coverages:c:7', 'bill:b']);
  expect(all[0]).toMatchObject({ url: '/items/i', sub: 'Croma' });
  expect(groups(all, '2026-12-23').map((g) => g.key)).toEqual(['today', 'yesterday']);
});

it('leaves out a reminder from before the thing was saved', () => {
  const all = list(seed('2026-12-23T15:00:00Z'), '2026-12-23T23:00');
  expect(all.map((n) => n.id)).toEqual(['bill:b']);
});

it('is new until it is opened or all are marked read', () => {
  const [n] = list(seed(stamp.created_at), '2026-12-23T20:00');
  expect(isNew(n!, null, [])).toBe(true);
  expect(isNew(n!, null, [n!.id])).toBe(false);
  expect(isNew(n!, '2026-12-23T20:00', [])).toBe(false);
});
