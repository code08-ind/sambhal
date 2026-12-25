// When sync runs: after every change here, on a message from the server, and by the timer
import { act, renderHook } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { outbox } from '@/db/schema';
import type { Db } from '@/db/types';
import { memoryDb } from '@/test/memoryDb';
import { saveRow } from '../local';
import { PLAN_MS, SOON_MS, STEP_MS, syncNow, useSyncRunner } from '../runner';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
const mockSync = jest.fn(async () => ({ conflictsLost: 0, pulled: 0 }));
jest.mock('../engine', () => ({
  ...jest.requireActual('../engine'),
  // As the real one: calls made while one is running wait for it
  createSyncEngine: () => {
    let running: Promise<unknown> | null = null;
    return { sync: () => (running ??= mockSync().finally(() => (running = null))) };
  },
}));
jest.mock('@/notifications/push', () => ({ registerPhone: async () => undefined }));
jest.mock('@/features/backup/engine', () => ({ runBackup: async () => undefined }));
jest.mock('@/features/forwarding/model', () => ({ syncForwarded: async () => undefined }));
jest.mock('@/features/feedback/model', () => ({ flushFeedback: async () => undefined }));
jest.mock('@/features/serviceCentres/store', () => ({
  refreshServiceCentres: async () => undefined,
}));
jest.mock('@/features/items/warrantyDefaults', () => ({
  refreshWarrantyDefaults: async () => undefined,
}));
const mockPlan = jest.fn(async () => false);
jest.mock('@/features/plans/model', () => ({ loadPlan: () => mockPlan(), itemLimit: () => null }));

// The server's channel
const mockLive = {
  topic: '',
  heard: () => undefined as void,
  status: (_s: string) => undefined as void,
  removed: 0,
};
jest.mock('@/lib/supabase', () => {
  const channel = {
    on: (_t: string, _f: unknown, run: () => void) => {
      mockLive.heard = run;
      return channel;
    },
    subscribe: (run: (s: string) => void) => {
      mockLive.status = run;
      return channel;
    },
  };
  return {
    supabase: {
      realtime: { setAuth: async () => undefined },
      channel: (topic: string) => {
        mockLive.topic = topic;
        return channel;
      },
      removeChannel: async () => void mockLive.removed++,
    },
  };
});

const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

let stop: () => void;
beforeEach(async () => {
  jest.useFakeTimers();
  mockDb = memoryDb();
  mockLive.removed = 0;
  useSession.setState({ session: { user: { id: 'u1' } } as never, ready: true });
  const hook = await renderHook(() => useSyncRunner());
  stop = () => void hook.unmount();
  await pass(0);
  mockSync.mockClear();
});
afterEach(async () => {
  await act(async () => stop());
  jest.useRealTimers();
});

const save = (name: string) =>
  saveRow(mockDb, 'items', { id: name, vault_id: 'v1', name, category: 'other', source: 'manual' });

it('sends a change made here at once, and several together', async () => {
  save('a');
  save('b');
  expect(mockSync).not.toHaveBeenCalled();
  await pass(SOON_MS + 10);
  expect(mockSync).toHaveBeenCalledTimes(1);
});

it('syncs when the server says something changed on another device', async () => {
  expect(mockLive.topic).toBe('user:u1');
  mockLive.status('SUBSCRIBED');
  await pass(SOON_MS + 10);
  mockSync.mockClear();
  mockLive.heard();
  await pass(SOON_MS + 10);
  expect(mockSync).toHaveBeenCalledTimes(1);
});

it('a change during a sync gets a sync of its own after it', async () => {
  let done: () => void = () => undefined;
  mockSync.mockImplementationOnce(
    () => new Promise((r) => (done = () => r({ conflictsLost: 0, pulled: 0 }))),
  );
  save('a');
  await pass(SOON_MS + 10);
  expect(mockSync).toHaveBeenCalledTimes(1);
  save('b');
  await pass(SOON_MS + 10);
  expect(mockSync).toHaveBeenCalledTimes(1);
  await act(async () => done());
  await pass(10);
  expect(mockSync).toHaveBeenCalledTimes(2);
});

it('has the screens read again only when a sync brought something', async () => {
  const before = useDataVersion.getState().version;
  await act(async () => syncNow());
  expect(useDataVersion.getState().version).toBe(before);
  mockSync.mockResolvedValueOnce({ conflictsLost: 0, pulled: 2 });
  await act(async () => syncNow());
  expect(useDataVersion.getState().version).toBe(before + 1);
});

it('asks every 15 seconds while no messages come, and once a minute when they do', async () => {
  await pass(STEP_MS * 4);
  expect(mockSync.mock.calls.length).toBeGreaterThanOrEqual(4);
  mockLive.status('SUBSCRIBED');
  await pass(SOON_MS + 10);
  mockSync.mockClear();
  await pass(STEP_MS * 8);
  expect(mockSync.mock.calls.length).toBeLessThanOrEqual(3);
  expect(mockSync.mock.calls.length).toBeGreaterThanOrEqual(1);
});

it('stops listening when nobody is signed in', async () => {
  await act(async () => useSession.setState({ session: null }));
  expect(mockLive.removed).toBe(1);
  save('a');
  await pass(STEP_MS * 2);
  expect(mockSync).not.toHaveBeenCalled();
});

it('keeps listening when one of the screens that use it closes', async () => {
  const other = await renderHook(() => useSyncRunner());
  await act(async () => void other.unmount());
  expect(mockLive.removed).toBe(0);
  save('a');
  await pass(SOON_MS + 10);
  expect(mockSync).toHaveBeenCalledTimes(1);
});

/** A sync that ends when told to */
const slowSync = () => {
  let done: () => void = () => undefined;
  mockSync.mockImplementationOnce(
    () => new Promise((r) => (done = () => r({ conflictsLost: 0, pulled: 0 }))),
  );
  return () => act(async () => done());
};

it('asked while one is running: another only when something is left to send, and only one', async () => {
  let done = slowSync();
  void syncNow();
  void syncNow();
  await pass(0);
  await done();
  await pass(10);
  expect(mockSync).toHaveBeenCalledTimes(1);

  mockSync.mockClear();
  done = slowSync();
  void syncNow();
  await pass(0);
  // Written past the listener, as the extra-private changes are
  mockDb
    .insert(outbox)
    .values({ table_name: 'items', row_id: 'a', op: 'upsert', base_seq: 0, created_at: 'now' })
    .run();
  void syncNow();
  void syncNow();
  await done();
  await pass(10);
  expect(mockSync).toHaveBeenCalledTimes(2);
});

it('asks for the plan once in 10 seconds, however many syncs, and not less than once after them', async () => {
  await pass(PLAN_MS);
  mockPlan.mockClear();
  for (let i = 0; i < 5; i++) {
    void syncNow();
    await pass(500);
  }
  expect(mockPlan.mock.calls.length).toBeLessThanOrEqual(1);
  await pass(PLAN_MS);
  expect(mockPlan.mock.calls.length).toBeGreaterThanOrEqual(1);
  expect(mockPlan.mock.calls.length).toBeLessThanOrEqual(2);
  // Other screens open, and it starts again: no reason to ask sooner
  mockPlan.mockClear();
  for (let i = 0; i < 5; i++) {
    await act(async () => stop());
    const hook = await renderHook(() => useSyncRunner());
    stop = () => void hook.unmount();
    await pass(100);
  }
  expect(mockPlan.mock.calls.length).toBeLessThanOrEqual(1);
});
