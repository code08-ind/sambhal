import { localStamp } from '@sambhal/shared';
import { useMemo } from 'react';
import { useSession } from '@/auth/session';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useFamily } from '@/features/family/useFamily';
import { readItems } from '@/features/items/useItems';
import { useForwarding } from '@/features/forwarding/model';
import { useReminderSettings } from '@/reminders/settings';
import { useUi } from '@/ui';
import { isNew, notices } from './model';
import { useInbox } from './store';

export function useNotices() {
  const { t, language } = useUi();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const version = useDataVersion((s) => s.version);
  const today = useToday();
  const settings = useReminderSettings();
  const bills = useForwarding((s) => s.bills);
  const { family } = useFamily();
  const { readUpTo, opened } = useInbox();
  const list = useMemo(
    () =>
      notices(db, {
        userId,
        settings,
        now: localStamp(new Date()),
        t,
        language,
        bills,
        family,
        things: readItems(version, today),
      }),

    [userId, settings, t, language, bills, family, version, today],
  );
  const fresh = new Set(list.filter((n) => isNew(n, readUpTo, opened)).map((n) => n.id));
  return { list, fresh, today };
}
