import { scheduled_notifications } from '@/db/schema';
import type { Db } from '@/db/types';
import type { WantedReminder } from '@/reminders/plan';
import { memoryDb } from '@/test/memoryDb';
import { cancelAll, type NotificationApi, reconcile } from '../scheduler';

let db: Db;
const api = () => {
  const scheduled = new Map<string, Date>();
  const fake: NotificationApi & {
    scheduled: Map<string, Date>;
    cancelled: string[];
    shown: string[];
  } = {
    scheduled,
    cancelled: [],
    shown: [],
    show: jest.fn(async (r) => void fake.shown.push(r.id)),
    pending: jest.fn(async () => new Set(scheduled.keys())),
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
      late: 0,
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
    expect(result).toEqual({ scheduled: 1, cancelled: 1, kept: 1, late: 0 });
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
    ).toEqual({ scheduled: 1, cancelled: 0, kept: 1, late: 0 });
  });

  describe('one whose time has passed', () => {
    const nine = w('renewals:r1:0', '2026-12-25T09:00', 'PUC expires today');

    it('is shown now if the phone still holds it, once', async () => {
      const a = api();
      await reconcile(db, [nine], a);
      // The app is opened at 9:40, and Android has held the alarm back
      expect(await reconcile(db, [], a, { past: () => [nine] })).toMatchObject({
        late: 1,
        cancelled: 0,
      });
      expect(a.shown).toEqual([nine.id]);
      expect(a.scheduled.size).toBe(0); // the held-back alarm can't show it a second time
      expect(await reconcile(db, [], a, { past: () => [nine] })).toMatchObject({ late: 0 });
      expect(a.shown).toEqual([nine.id]);
    });

    it('is not shown again if it came on time', async () => {
      const a = api();
      await reconcile(db, [nine], a);
      a.scheduled.delete(nine.id); // Android showed it
      await reconcile(db, [], a, { past: () => [nine] });
      expect(a.shown).toEqual([]);
      expect(db.select().from(scheduled_notifications).all()).toEqual([]);
    });

    it('is not shown if this phone never had it, or it no longer applies', async () => {
      const a = api();
      await reconcile(db, [], a, { past: () => [nine] });
      await reconcile(db, [nine], a);
      await reconcile(db, [], a, { past: () => [] }); // marked renewed meanwhile
      expect(a.shown).toEqual([]);
      expect(a.scheduled.size).toBe(0);
    });
  });

  it('sets unchanged ones again when the app starts: the phone may have dropped them', async () => {
    const r = w('renewals:r1:3', '2026-12-13T09:00');
    await reconcile(db, [r], api());
    const a = api(); // the alarms are gone, our record of them is not
    expect(await reconcile(db, [r], a, { rearm: true })).toMatchObject({ scheduled: 0, kept: 1 });
    expect([...a.scheduled.keys()]).toEqual([r.id]);
  });

  it('cancels everything on sign-out', async () => {
    await reconcile(db, [w('renewals:r1:3', '2026-12-13T09:00')], api());
    const a = api();
    await cancelAll(db, a);
    expect(a.cancelled).toEqual(['renewals:r1:3']);
    expect(db.select().from(scheduled_notifications).all()).toEqual([]);
  });
});
