import { useMemo } from 'react';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { listRenewals } from './model';

/** All renewals with today's state, re-read after every change */
export function useRenewals() {
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const renewals = useMemo(() => listRenewals(db, today), [today, version]);
  return { renewals, today };
}
