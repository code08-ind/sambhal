// The plan as the server says it is: what the screens show, and the free limit gone while one is on
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { createItem } from '@/features/items/model';
import { tellIfOverLimit } from '@/features/limits/FreeLimitSheet';
import { LimitMeter } from '@/features/limits/LimitMeter';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { itemLimit, loadPlan, type PlanStatus, usePlan } from '../model';
import { PlansScreen } from '../PlansScreen';
import { YourPlanScreen } from '../YourPlanScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
let mockAnswer: object | null = null;
let mockRefused = false;
jest.mock('@/lib/functions', () => ({
  callFunction: async (path: string) =>
    mockRefused
      ? { ok: false, status: 401 }
      : path === 'subscription' && mockAnswer
        ? { ok: true, json: async () => mockAnswer }
        : null,
}));
const mockGetUser = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getUser: () => mockGetUser(), signOut: async () => ({ error: null }) } },
}));
const mockResetTo = jest.fn();
jest.mock('@/lib/nav', () => ({
  ...jest.requireActual('@/lib/nav'),
  resetTo: (to: string) => mockResetTo(to),
}));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));

const USER = '11111111-1111-4111-8111-111111111111';
const plus: PlanStatus = {
  plan: 'plus',
  from_family: false,
  period: 'year',
  paid_until: '2027-12-23T18:30:00Z', // midnight in India
  renews: true,
  payment_failed: false,
};
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

beforeEach(() => {
  n = 0;
  mockAnswer = null;
  usePlan.getState().clear();
  useSession.setState({ session: { user: { id: USER } } as never });
  mockDb = memoryDb();
  mockDb
    .insert(vaults)
    .values({
      id: VAULT,
      kind: 'personal',
      name: 'Me',
      owner_id: USER,
      created_at: 'x',
      updated_at: 'x',
      server_seq: 1,
    })
    .run();
});

test('a login the server ended leaves the app at once; one it only could not check does not', async () => {
  mockRefused = true;
  const settle = () => new Promise((r) => setTimeout(r, 0));
  try {
    for (const error of [null, { name: 'AuthRetryableFetchError' }]) {
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error });
      expect(await loadPlan()).toBe(false);
      await settle();
    }
    expect(mockResetTo).not.toHaveBeenCalled();
    for (const error of [
      { name: 'AuthSessionMissingError' },
      { name: 'AuthApiError', code: 'user_banned' }, // the account is being deleted
    ]) {
      mockResetTo.mockClear();
      mockGetUser.mockResolvedValueOnce({ data: { user: null }, error });
      await loadPlan();
      await settle();
      expect(mockResetTo).toHaveBeenCalledWith('/welcome');
    }
  } finally {
    mockRefused = false;
  }
});

test('a new plan is noticed once, and lifts the limit; no answer changes nothing', async () => {
  expect(itemLimit()).toBe(5);
  mockAnswer = { ...plus, available: true };
  expect(await loadPlan()).toBe(true);
  expect(await loadPlan()).toBe(false);
  expect(itemLimit()).toBeGreaterThan(1_000_000);
  mockAnswer = null; // offline
  expect(await loadPlan()).toBe(false);
  expect(usePlan.getState().status?.plan).toBe('plus');
  mockAnswer = { ...plus, plan: 'free' };
  await loadPlan();
  expect(itemLimit()).toBe(5);
});

test('the free limit is neither shown nor told while a plan is on', async () => {
  let last = '';
  for (let i = 0; i < 12; i++) {
    last = createItem(mockDb, VAULT, { name: `Thing ${i}`, category: 'other' }, makeId);
  }
  usePlan.setState({ status: plus });
  expect(tellIfOverLimit(last, 'over')).toBe(false);
  await render(<LimitMeter />);
  expect(screen.queryByText('10 of 10')).toBeNull();
});

test('Your plan: when it renews, ends, comes from the family, or could not be paid', async () => {
  usePlan.setState({ status: plus });
  const { rerender } = await render(<YourPlanScreen />);
  expect(screen.getByText('Renews on 24 Dec 2027')).toBeTruthy();
  expect(screen.getByText('Unlimited items')).toBeTruthy();
  await act(async () =>
    usePlan.setState({ status: { ...plus, renews: false, payment_failed: true } }),
  );
  await rerender(<YourPlanScreen />);
  expect(screen.getByText('Ends on 23 Dec 2027')).toBeTruthy();
  expect(screen.getByText(/didn’t go through/)).toBeTruthy();
  mockAnswer = { ...plus, plan: 'family', next: { plan: 'plus', starts: plus.paid_until } };
  await act(async () => void (await loadPlan()));
  await rerender(<YourPlanScreen />);
  expect(screen.getByText('Then Plus from 24 Dec 2027')).toBeTruthy();
  await act(async () =>
    usePlan.setState({ status: { ...plus, from_family: true, paid_until: null } }),
  );
  await rerender(<YourPlanScreen />);
  expect(screen.getByText('From your family’s plan')).toBeTruthy();
});

test('the plans show the new prices, and nothing to buy here', async () => {
  await render(<PlansScreen />);
  expect(screen.getByText('₹1,199/year')).toBeTruthy();
  expect(screen.getByText('₹2,499/year')).toBeTruthy();
  await fireEvent.press(screen.getByText('Monthly'));
  expect(screen.getByText('₹129/month')).toBeTruthy();
  expect(screen.getByText('₹249/month')).toBeTruthy();
  expect(screen.getByText('Plans can’t be bought in the app')).toBeTruthy();
  expect(screen.queryByText('Continue')).toBeNull();
});
