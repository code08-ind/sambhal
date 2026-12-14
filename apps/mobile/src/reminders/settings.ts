// The user's reminder choices (Settings - Reminders; FR-REM-2, FR-REM-5), kept on the profile so
// they follow the account: `reminder_defaults` (offsets per group, time of day, family) and
// `quiet_start` / `quiet_end`. Until the profile reaches the phone, the PRD defaults apply.
import { readReminderSettings, type ReminderSettings } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { useMemo } from 'react';
import { useSession } from '@/auth/session';
import { dataChanged, useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import type { Db } from '@/db/types';
import { saveRow } from '@/sync/local';

export function getReminderSettings(d: Db, userId: string | null): ReminderSettings {
  const row = userId ? d.select().from(profiles).where(eq(profiles.id, userId)).get() : undefined;
  return readReminderSettings(row?.reminder_defaults, row?.quiet_start, row?.quiet_end);
}

export function useReminderSettings(): ReminderSettings {
  const userId = useSession((s) => s.session?.user.id ?? null);
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  return useMemo(() => getReminderSettings(db, userId), [userId, version]);
}

/** Saves a change to the profile (it syncs). False when the profile isn't on the phone yet. */
export function saveReminderSettings(
  d: Db,
  userId: string,
  change: Partial<ReminderSettings>,
): boolean {
  const row = d.select().from(profiles).where(eq(profiles.id, userId)).get();
  if (!row) return false;
  const now = readReminderSettings(row.reminder_defaults, row.quiet_start, row.quiet_end);
  const next = { ...now, ...change };
  saveRow(d, 'profiles', {
    id: userId,
    reminder_defaults: {
      ...row.reminder_defaults,
      offsets: next.offsets,
      time: next.time,
      family: next.family,
    },
    quiet_start: `${next.quietStart}:00`,
    quiet_end: `${next.quietEnd}:00`,
  });
  dataChanged();
  return true;
}
