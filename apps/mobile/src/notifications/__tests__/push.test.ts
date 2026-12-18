import { sync_state } from '@/db/schema';
import { memoryDb } from '@/test/memoryDb';
import { forgetPhone, registerPhone, retryForget } from '../push';

const mockCalls: [string, Record<string, unknown>][] = [];
let mockProject: string | undefined;
let mockAllowed = true;
let mockOnline = true;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (!mockOnline) return { error: { message: 'offline' } };
      mockCalls.push([fn, args]);
      return { error: null };
    },
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockProject ? { eas: { projectId: mockProject } } : {} };
    },
  },
}));
jest.mock('expo-notifications', () => ({
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[abcdefghijkl]' })),
}));
jest.mock('../native', () => ({ notificationsAllowed: async () => mockAllowed }));

it('tells the server how far the phone has synced, and no more than it must', async () => {
  const db = memoryDb();
  const at = (seq: number) =>
    db
      .insert(sync_state)
      .values({ id: 1, schema_version: 1, last_pull_seq: seq })
      .onConflictDoUpdate({ target: sync_state.id, set: { last_pull_seq: seq } })
      .run();
  at(5);
  await registerPhone(db, 0);
  expect(mockCalls).toHaveLength(0); // no Expo project yet
  mockProject = 'p';
  mockAllowed = false;
  await registerPhone(db, 0);
  expect(mockCalls).toHaveLength(0); // notifications not allowed
  mockAllowed = true;
  await registerPhone(db, 0);
  expect(mockCalls[0]).toEqual([
    'register_device',
    expect.objectContaining({ seen_seq: 5, token: 'ExponentPushToken[abcdefghijkl]' }),
  ]);
  await registerPhone(db, 60_000);
  expect(mockCalls).toHaveLength(1); // nothing new
  at(6);
  await registerPhone(db, 120_000);
  expect(mockCalls).toHaveLength(2);
  await registerPhone(db, 120_000 + 7 * 3_600_000);
  expect(mockCalls).toHaveLength(3); // hello
  await forgetPhone();
  expect(mockCalls.at(-1)?.[0]).toBe('forget_device');

  // Signed out offline: done before anything else once there is a connection, then not again
  mockOnline = false;
  await forgetPhone();
  mockOnline = true;
  await registerPhone(db, 120_000 + 8 * 3_600_000);
  expect(mockCalls.slice(-2).map((c) => c[0])).toEqual(['forget_device', 'register_device']);
  await retryForget();
  expect(mockCalls.at(-1)?.[0]).toBe('register_device');
});
