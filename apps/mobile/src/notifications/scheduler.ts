// Makes the phone's scheduled notifications match the wanted list (reminders/plan.ts). Each one is
// recorded in scheduled_notifications, so only what changed is cancelled or scheduled again.
// Reminders fire without internet (FR-REM-3): they are scheduled on the phone itself.
import { fromStamp } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { scheduled_notifications } from '@/db/schema';
import type { Db } from '@/db/types';
import type { WantedReminder } from '@/reminders/plan';

export interface NotificationApi {
  schedule(r: WantedReminder, at: Date): Promise<void>;
  cancel(id: string): Promise<void>;
}

const signature = (r: WantedReminder) => `${r.title}\n${r.body}\n${r.url}\n${r.category}`;

export interface ReconcileResult {
  scheduled: number;
  cancelled: number;
  kept: number;
}

export async function reconcile(
  db: Db,
  wanted: readonly WantedReminder[],
  api: NotificationApi,
): Promise<ReconcileResult> {
  const have = new Map(
    db
      .select()
      .from(scheduled_notifications)
      .all()
      .map((r) => [r.notification_id, r]),
  );
  const want = new Map(wanted.map((w) => [w.id, w]));
  const result: ReconcileResult = { scheduled: 0, cancelled: 0, kept: 0 };

  for (const [id] of have) {
    if (want.has(id)) continue;
    await api.cancel(id).catch(() => undefined);
    db.delete(scheduled_notifications).where(eq(scheduled_notifications.notification_id, id)).run();
    result.cancelled++;
  }

  for (const w of wanted) {
    const old = have.get(w.id);
    const sig = signature(w);
    if (old && old.fire_at === w.at && old.signature === sig) {
      result.kept++;
      continue;
    }
    // Scheduling with the same id replaces the old one
    await api.schedule(w, fromStamp(w.at));
    db.insert(scheduled_notifications)
      .values({
        notification_id: w.id,
        source_table: w.source_table,
        source_id: w.source_id,
        offset_days: w.offset,
        fire_at: w.at,
        signature: sig,
      })
      .onConflictDoUpdate({
        target: scheduled_notifications.notification_id,
        set: { fire_at: w.at, signature: sig, offset_days: w.offset },
      })
      .run();
    result.scheduled++;
  }
  return result;
}

/** Cancels everything (sign-out, notifications turned off) */
export async function cancelAll(db: Db, api: Pick<NotificationApi, 'cancel'>): Promise<void> {
  for (const r of db.select().from(scheduled_notifications).all()) {
    await api.cancel(r.notification_id).catch(() => undefined);
  }
  db.delete(scheduled_notifications).run();
}
