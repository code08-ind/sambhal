import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Linking, Share } from 'react-native';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { supabase } from '@/lib/supabase';
import { syncNow } from '@/sync/runner';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { SharedLinksScreen } from '../SharedLinksScreen';
import { ShareLinkScreen } from '../ShareLinkScreen';
import { linkUrl } from '../server';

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
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('@/lib/config', () => ({ config: { siteUrl: 'https://sambhal.example' } }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));

const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const press = async (role: 'button' | 'switch' | 'radio', name: string | RegExp) =>
  act(async () => void fireEvent.press(screen.getByRole(role, { name })));
const URL = 'https://sambhal.example/s/7Kq2xV9mAbCd';
let ids: ReturnType<typeof seedHome>;

beforeEach(() => {
  jest.clearAllMocks();
  let n = 0;
  mockDb = memoryDb();
  mockDb
    .insert(vaults)
    .values({
      id: VAULT,
      kind: 'personal',
      name: 'Me',
      owner_id: 'me',
      created_at: 'x',
      updated_at: 'x',
    })
    .run();
  ids = seedHome(mockDb, () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
  rpc.mockImplementation(async (fn: string) =>
    fn === 'share_link_create'
      ? {
          data: { id: 'l1', token: '7Kq2xV9mAbCd', expires_at: '2026-12-12T09:00:00Z' },
          error: null,
        }
      : { data: null, error: null },
  );
});

it('makes a link with the chosen details, after backing up what is waiting', async () => {
  await render(<ShareLinkScreen itemId={ids.washer} />);
  expect(screen.queryByText(/Price paid: /)).toBeNull();
  await press('switch', 'Price paid');
  expect(screen.getByText('Price paid: ₹32,990')).toBeOnTheScreen();
  await press('radio', '30 days');
  await press('button', 'Make link');
  expect(syncNow).toHaveBeenCalled();
  expect(rpc).toHaveBeenCalledWith('share_link_create', {
    item: ids.washer,
    days: 30,
    price: true,
    service: true,
    serial: false,
  });
  expect(screen.getByText('Anyone with this link can see it until 12 Dec 2026.')).toBeOnTheScreen();

  await press('button', 'Copy');
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(URL);
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await press('button', 'WhatsApp');
  expect(decodeURIComponent(open.mock.calls[0]![0])).toContain(URL);
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await press('button', 'Share');
  expect(share.mock.calls[0]![0]).toMatchObject({ message: expect.stringContaining(URL) });

  await press('button', 'Stop sharing');
  expect(rpc).toHaveBeenCalledWith('share_link_stop', { link: 'l1' });
  expect(screen.queryByText('Your link is ready')).toBeNull();
});

it.each([
  [{ code: 'P0001', message: 'too_many' }, /a lot of links for one day/],
  [{ code: 'P0001', message: 'forbidden' }, /Ask the vault's owner/],
  [{ code: 'P0001', message: 'not_found' }, /isn't backed up yet/],
  [{ code: '', message: 'Network request failed' }, /Connect to the internet/],
  [{ code: 'XX000', message: 'boom' }, /Something went wrong/],
])('says why no link was made: %j', async (error, words) => {
  rpc.mockResolvedValue({ data: null, error });
  await render(<ShareLinkScreen itemId={ids.washer} />);
  await press('button', 'Make link');
  expect(screen.getByText(words)).toBeOnTheScreen();
  expect(screen.queryByText('Your link is ready')).toBeNull();
});

it('lists links, stops one and offers an ended one again', async () => {
  const link = { category: 'electronics', mine: true };
  const links = [
    {
      ...link,
      id: 'a',
      item_id: 'i1',
      name: 'Sony TV',
      opened: 3,
      works: true,
      ends_at: '2026-12-12T09:00:00Z',
    },
    {
      ...link,
      id: 'b',
      item_id: 'i2',
      name: 'Honda Activa 6G',
      opened: 1,
      works: false,
      ends_at: '2026-11-20T09:00:00Z',
    },
  ];
  rpc.mockImplementation(async (fn: string, args?: { link: string }) => {
    if (fn === 'share_link_stop') links.find((l) => l.id === args!.link)!.works = false;
    return { data: fn === 'share_links_list' ? links.map((l) => ({ ...l })) : null, error: null };
  });
  await render(<SharedLinksScreen />);
  await act(async () => undefined);
  expect(screen.getByText('Works until 12 Dec 2026 · opened 3 times')).toBeOnTheScreen();
  expect(screen.getByText('Ended 20 Nov 2026')).toBeOnTheScreen();
  await press('button', 'Share again');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/items/[id]/share',
    params: { id: 'i2' },
  });
  await press('button', 'Stop');
  expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
  expect(screen.getAllByRole('button', { name: 'Share again' })).toHaveLength(2);
});

it('says when the list could not be loaded, and tries again', async () => {
  rpc.mockRejectedValueOnce(new Error('offline'));
  await render(<SharedLinksScreen />);
  await act(async () => undefined);
  expect(screen.getByText('Connect to the internet and try again.')).toBeOnTheScreen();
  rpc.mockResolvedValue({ data: [], error: null });
  await press('button', 'Try again');
  expect(screen.getByText(/^No links yet/)).toBeOnTheScreen();
});

it('opens the page in the language of the one who shares', () => {
  expect([linkUrl('T', 'en'), linkUrl('T', 'hi')]).toEqual([
    'https://sambhal.example/s/T',
    'https://sambhal.example/hi/s/T',
  ]);
});
