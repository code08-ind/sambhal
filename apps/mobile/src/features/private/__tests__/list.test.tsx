// The list of extra-private things (Designs/Private things, - Empty, - Locked)
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { coverages, items, renewals, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { usePrivateKey } from '../key';
import { privateThings } from '../list';
import { PrivateListScreen } from '../ListScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('@/data/changes', () => ({
  ...jest.requireActual('@/data/changes'),
  useToday: () => '2026-12-05',
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const VAULT = '10000000-0000-0000-0000-000000000001';
const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
const add = (id: string, name: string, more: Partial<typeof items.$inferInsert> = {}) =>
  mockDb
    .insert(items)
    .values({ id, vault_id: VAULT, name, sealed: 'v1.c2VhbGVk', ...stamp, ...more })
    .run();
const renewal = (item_id: string, due_on: string) =>
  mockDb
    .insert(renewals)
    .values({
      id: `r-${item_id}-${due_on}`,
      vault_id: VAULT,
      item_id,
      kind: 'other',
      title: 'x',
      due_on,
      ...stamp,
    })
    .run();
const cover = (item_id: string, ends_on: string) =>
  mockDb
    .insert(coverages)
    .values({
      id: `c-${item_id}`,
      vault_id: VAULT,
      item_id,
      kind: 'warranty',
      starts_on: '2020-01-01',
      ends_on,
      ...stamp,
    })
    .run();
const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(async () => {
  jest.clearAllMocks();
  mockDb = memoryDb();
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: 'u', ...stamp })
    .run();
  usePrivateKey.setState({ key: new Uint8Array(32) });
  await act(async () => void (await i18n.changeLanguage('en')));
});

it('lists them, soonest first, with their next date', async () => {
  add('gold', 'Gold bangles');
  add('sold', 'Old ring', { status: 'sold' });
  add('late', 'Locker');
  renewal('late', '2026-12-01');
  add('pass', 'Passport - Amit');
  cover('pass', '2031-03-14');
  add('health', 'Health policy - Sunita');
  cover('health', '2028-01-01');
  renewal('health', '2027-01-11');
  add('gone', 'Deleted', { deleted_at: 'x' });
  add('plain', 'Fridge', { sealed: null });
  await render(<PrivateListScreen />);
  expect(screen.getByText('5 private things')).toBeOnTheScreen();
  expect(
    screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel as string | undefined)
      .filter((l) => l?.includes(', ')),
  ).toEqual([
    'Health policy - Sunita, Due 11 Jan 2027 · 37 days left',
    'Passport - Amit, Expires 14 Mar 2031',
    'Locker, Was due 1 Dec 2026',
    'Gold bangles, No dates',
    'Old ring, Sold',
  ]);
  await fireEvent.press(button(/^Passport/));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/items/[id]',
    params: { id: 'pass' },
  });
  await fireEvent.press(button(/^Make a new recovery code/));
  expect(router.push).toHaveBeenLastCalledWith('/private/new-code');
});

it('says how to start when there are none', async () => {
  await render(<PrivateListScreen />);
  expect(screen.getByText('Nothing private yet')).toBeOnTheScreen();
  await fireEvent.press(button('Choose a thing'));
  expect(router.navigate).toHaveBeenCalledWith('/items');
});

it('a phone without the key says how many, and leads to opening them', async () => {
  usePrivateKey.setState({ key: null });
  add('a', 'Extra private', { locked: 1 });
  add('b', 'Extra private', { locked: 1 });
  expect(privateThings(mockDb, '2026-12-05')).toEqual({ open: [], locked: 2 });
  await render(<PrivateListScreen />);
  expect(screen.getByText(/^You have 2 private things\./)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /recovery code/ })).toBeNull();
  await fireEvent.press(button('Open them'));
  expect(router.push).toHaveBeenCalledWith('/private/open');
});
