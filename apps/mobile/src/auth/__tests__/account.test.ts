import type { Session } from '@supabase/supabase-js';
import { items, outbox } from '@/db/schema';
import type { Db } from '@/db/types';
import { useFeedback } from '@/features/feedback/model';
import { usePrefs } from '@/prefs/store';
import { saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';
import { claimPhone } from '../account';
import { startSessionListener, useSession } from '../session';

const mockAuth = { change: null as null | ((e: string, s: Session | null) => Promise<void>) };
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: (fn: never) => {
        mockAuth.change = fn;
      },
    },
  },
}));

const as = (id: string) => ({ user: { id } }) as Session;
let db: Db;

beforeEach(() => {
  db = memoryDb();
  usePrefs.setState({ accountId: null, setupDone: false });
});

it('keeps the data when a login ends and the same person returns, clears it for someone else', async () => {
  startSessionListener((id) => claimPhone(db, id));
  await mockAuth.change!('SIGNED_IN', as('A'));
  usePrefs.setState({ setupDone: true });
  saveRow(db, 'items', { id: 'a', vault_id: 'v', name: 'Fridge' });
  useFeedback.setState({ entries: [{ id: 'f', sent: false } as never] });

  await mockAuth.change!('SIGNED_OUT', null); // expired, not the Sign out button
  await mockAuth.change!('SIGNED_IN', as('A'));
  expect(db.select().from(items).all()).toHaveLength(1);
  expect(db.select().from(outbox).all()).toHaveLength(1);

  await mockAuth.change!('SIGNED_OUT', null);
  const seen: number[] = [];
  const stop = useSession.subscribe((s) => {
    if (s.session?.user.id === 'B') seen.push(db.select().from(items).all().length);
  });
  await mockAuth.change!('SIGNED_IN', as('B'));
  stop();
  expect(seen).toEqual([0]); // already cleared when B first appears
  expect(db.select().from(outbox).all()).toHaveLength(0);
  expect(usePrefs.getState()).toMatchObject({ accountId: 'B', setupDone: false });
  expect(useFeedback.getState().entries).toEqual([]);
});

it('the app lock is off for each account until it turns it on', async () => {
  expect(usePrefs.getInitialState().appLock.enabled).toBe(false);
  await claimPhone(db, 'A');
  usePrefs.getState().setAppLock({ enabled: true, after: 1 });
  await claimPhone(db, 'A'); // the login had expired: still theirs
  expect(usePrefs.getState().appLock).toMatchObject({ enabled: true, after: 1 });
  await claimPhone(db, 'B');
  expect(usePrefs.getState().appLock).toMatchObject({ enabled: false, after: 5 });
});

it('stays signed out if the other account could not be cleared', async () => {
  useSession.setState({ session: null, ready: true });
  usePrefs.setState({ accountId: 'A' });
  jest.spyOn(db, 'transaction').mockImplementation(() => {
    throw new Error('disk');
  });
  startSessionListener((id) => claimPhone(db, id));
  await expect(claimPhone(db, 'B')).rejects.toThrow('disk');
  expect(usePrefs.getState().accountId).toBe('A');
});
