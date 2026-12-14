import { scheduled_notifications } from '@/db/schema';
import type { Db } from '@/db/types';
import type { WantedReminder } from '@/reminders/plan';
import { memoryDb } from '@/test/memoryDb';
import { cancelAll, type NotificationApi, reconcile } from '../scheduler';

let db: Db;
const api = () => {
  const scheduled = new Map<string, Date>();
  const fake: NotificationApi & { scheduled: Map<string, Date>; cancelled: string[] } = {
    scheduled,
    cancelled: [],
    schedule: jest.fn(async (r, at) => void scheduled.set(r.id, at)),
    cancel: jest.fn(async (id) => {
      fake.cancelled.push(id);
      scheduled.delete(id);
    }),
  };
  return fake;
};

const w = (id: string, at: string, title = 'Car insurance renews in 3 days'): WantedReminder => ({
  id,
  source_table: 'renewals',
  source_id: id.split(':')[1]!,
  offset: Number(id.split(':')[2]),
  at,
  title,
  body: 'Tap to renew or snooze.',
  url: '/renewals/r1',
  category: 'renewal',
});

beforeEach(() => {
  db = memoryDb();
});

describe('reconcile', () => {
  it('schedules new reminders at local time and records them', async () => {
    const a = api();
    expect(await reconcile(db, [w('renewals:r1:3', '2026-12-13T09:00')], a)).toEqual({
      scheduled: 1,
      cancelled: 0,
      kept: 0,
    });
    const at = a.scheduled.get('renewals:r1:3')!;
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([
      2026, 11, 13, 9,
    ]);
    expect(db.select().from(scheduled_notifications).all()).toEqual([
      expect.objectContaining({ notification_id: 'renewals:r1:3', fire_at: '2026-12-13T09:00' }),
    ]);
  });

  it('leaves unchanged ones alone, rewrites changed ones, cancels removed ones', async () => {
    const a = api();
    await reconcile(
      db,
      [w('renewals:r1:3', '2026-12-13T09:00'), w('renewals:r1:0', '2026-12-16T09:00')],
      a,
    );
    const b = api();
    const result = await reconcile(
      db,
      [
        w('renewals:r1:3', '2026-12-13T09:00'), // same
        w('renewals:r2:15', '2027-01-01T09:00', 'Health insurance renews in 15 days'), // new
      ],
      b,
    );
    expect(result).toEqual({ scheduled: 1, cancelled: 1, kept: 1 });
    expect(b.cancelled).toEqual(['renewals:r1:0']);

    const c = api();
    // Renamed: the same reminder gets its new text
    expect(
      await reconcile(
        db,
        [
          w('renewals:r1:3', '2026-12-13T09:00', 'Car policy renews in 3 days'),
          w('renewals:r2:15', '2027-01-01T09:00', 'Health insurance renews in 15 days'),
        ],
        c,
      ),
    ).toEqual({ scheduled: 1, cancelled: 0, kept: 1 });
  });

  it('cancels everything on sign-out', async () => {
    await reconcile(db, [w('renewals:r1:3', '2026-12-13T09:00')], api());
    const a = api();
    await cancelAll(db, a);
    expect(a.cancelled).toEqual(['renewals:r1:3']);
    expect(db.select().from(scheduled_notifications).all()).toEqual([]);
  });
});
