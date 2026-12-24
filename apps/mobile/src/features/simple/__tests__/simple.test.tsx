import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useNetworkState } from 'expo-network';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useSession } from '@/auth/session';
import { outbox, profiles, sync_issues, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { useAddSheet } from '@/features/capture/actions';
import { FamilyScreen } from '@/features/family/FamilyScreen';
import { HomeScreen } from '@/features/home/HomeScreen';
import { ItemsScreen } from '@/features/items/ItemsScreen';
import { coverageNow, createItem } from '@/features/items/model';
import { FreeLimitSheet, tellIfOverLimit } from '@/features/limits/FreeLimitSheet';
import { HelpScreen } from '@/features/settings/HelpScreen';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { TabBar, useToast } from '@/ui';
import { SimpleThingsScreen, WhatBrokeScreen } from '../SimpleThingsScreen';
import { coverLine } from '../ThingRow';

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
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  useFocusEffect: (run: () => void) => require('react').useEffect(run, [run]),
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    navigate: jest.fn(),
  },
}));

const USER = '11111111-1111-4111-8111-111111111111';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const button = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useNetworkState).mockReturnValue({ isConnected: true, isInternetReachable: true });
  n = 0;
  mockDb = memoryDb();
  const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: USER, ...stamp })
    .run();
  mockDb
    .insert(profiles)
    .values({ id: USER, display_name: 'Sunita', ...stamp } as never)
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  useAddSheet.setState({ open: false, attachTo: null });
  useToast.setState({ toast: null });
  await act(async () => {
    await i18n.changeLanguage('en');
    usePrefs.setState({ uiMode: 'simple', textBoost: 0 });
  });
});
afterEach(() => act(() => usePrefs.setState({ uiMode: 'standard', textBoost: 0 })));

describe('Simple Mode', () => {
  it('Home has four big buttons and what is coming up', async () => {
    seedHome(mockDb, makeId);
    await render(<HomeScreen />);
    expect(screen.getByText('Namaste, Sunita ji')).toBeOnTheScreen();
    expect(button('Return window closes today, boAt Airdopes')).toBeOnTheScreen();
    await fireEvent.press(button('My things'));
    expect(router.navigate).toHaveBeenCalledWith('/items');
    await fireEvent.press(button('Something broke'));
    expect(router.push).toHaveBeenCalledWith('/broke');
    await fireEvent.press(button('Add a bill'));
    expect(useAddSheet.getState().open).toBe(true);
  });

  it('lists things with one plain line each', async () => {
    seedHome(mockDb, makeId);
    await render(<SimpleThingsScreen />);
    expect(button('LG Washing Machine, Covered for 2 years')).toBeOnTheScreen();
    expect(button('Samsung 253L Fridge, Warranty ends in 20 days')).toBeOnTheScreen();
    expect(button('Voltas 1.5T AC, Warranty over')).toBeOnTheScreen();
    expect(button('boAt Airdopes, Return window closes today')).toBeOnTheScreen();
  });

  it('never rounds cover up to years it does not have', () => {
    const line = (ends_on: string) =>
      coverLine(
        coverageNow({ kind: 'warranty', starts_on: '2026-01-01', ends_on } as never, '2026-12-05'),
        i18n.t,
      ).text;
    expect(line('2027-07-01')).toBe('Covered');
    expect(line('2027-12-04')).toBe('Covered for 1 year');
    expect(line('2028-07-01')).toBe('Covered for 1 year');
  });

  it('Something broke leads to the claim for the thing picked', async () => {
    const { washer } = seedHome(mockDb, makeId);
    await render(<WhatBrokeScreen />);
    await fireEvent.press(button(/^LG Washing Machine/));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/items/[id]/claim',
      params: { id: washer },
    });
  });

  it('has three labelled tabs and no Add button', async () => {
    const routes = ['home', 'items', 'calendar', 'family', 'help'].map((name) => ({
      key: name,
      name,
    }));
    await render(
      <TabBar
        state={{ index: 0, routes }}
        navigateToTab={jest.fn()}
        emitter={{ emit: jest.fn() }}
      />,
    );
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual([
      'Home',
      'My things',
      'Help',
    ]);
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => usePrefs.setState({ uiMode: 'standard' }));
    expect(screen.getAllByRole('tab')).toHaveLength(4);
  });
});

describe('Help', () => {
  it('reads the coming reminders aloud in the chosen language, and stops', async () => {
    seedHome(mockDb, makeId);
    await render(<HelpScreen tab />);
    await fireEvent.press(button('Read my reminders aloud'));
    const [text, options] = jest.mocked(Speech.speak).mock.calls[0]!;
    expect(text).toMatch(
      /^You have 5 reminders coming up\. Return window closes today, boAt Airdopes/,
    );
    expect(options?.language).toBe('en-IN');
    await fireEvent.press(button('Stop reading'));
    expect(Speech.stop).toHaveBeenCalled();
    expect(button('Read my reminders aloud')).toBeOnTheScreen();
  });

  it('makes text bigger in two steps, then back', async () => {
    await render(<HelpScreen tab />);
    await fireEvent.press(button('Make text bigger'));
    await fireEvent.press(button('Make text bigger'));
    expect(usePrefs.getState().textBoost).toBe(2);
    await fireEvent.press(button('Make text normal size'));
    expect(usePrefs.getState().textBoost).toBe(0);
  });

  it('keeps Settings within reach in Simple Mode', async () => {
    await render(<HelpScreen tab />);
    await fireEvent.press(button('Settings'));
    expect(router.push).toHaveBeenCalledWith('/settings');
  });
});

describe('Standard Home and Family', () => {
  beforeEach(() => act(() => usePrefs.setState({ uiMode: 'standard' })));

  it('starts with ways to add when nothing is saved', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText('Add your first bill to get reminders')).toBeOnTheScreen();
    await fireEvent.press(button(/^Add a renewal/));
    expect(router.push).toHaveBeenCalledWith('/renewals/new');
    await fireEvent.press(button(/^Scan a bill/));
    expect(useAddSheet.getState().open).toBe(true);
  });

  it('says when offline, how much is waiting, and which things', async () => {
    const { earbuds } = seedHome(mockDb, makeId);
    mockDb.delete(outbox).run();
    mockDb
      .insert(outbox)
      .values({ table_name: 'items', row_id: earbuds, op: 'upsert', created_at: 'x' })
      .run();
    await render(<HomeScreen />);
    expect(screen.queryByText(/You are offline/)).toBeNull();
    jest.mocked(useNetworkState).mockReturnValue({ isConnected: false });
    await render(<HomeScreen />);
    expect(screen.getByText(/You are offline/)).toBeOnTheScreen();
    expect(screen.getByText('Pending 1')).toBeOnTheScreen();
    expect(screen.getAllByText('Not synced')).toHaveLength(1);
  });

  it('Family offers both ways into a vault', async () => {
    await render(<FamilyScreen />);
    expect(screen.getByText('Share bills with your family')).toBeOnTheScreen();
    expect(button('Create a family vault')).toBeOnTheScreen();
    expect(button('Join with an invite')).toBeOnTheScreen();
  });
});

describe('Free limit', () => {
  const add = (count: number) => {
    let id = '';
    for (let i = 0; i < count; i++)
      id = createItem(mockDb, VAULT, { name: `Thing ${i + 1}`, category: 'other' }, makeId);
    return id;
  };

  it('explains item 11 once, then only mentions it', async () => {
    expect(tellIfOverLimit(add(10), 'x')).toBe(false);
    const over = add(1);
    await render(<FreeLimitSheet />);
    await act(async () => {
      expect(tellIfOverLimit(over, 'x')).toBe(true);
    });
    expect(screen.getByText(/backs up 10 items. This is item 11/)).toBeOnTheScreen();
    await fireEvent.press(button('Not now'));
    expect(screen.queryByText(/This is item 11/)).toBeNull();
    expect(tellIfOverLimit(add(1), 'On this phone only')).toBe(true);
    expect(useToast.getState().toast?.message).toBe('On this phone only');
  });

  it('marks items the server refused', async () => {
    await act(async () => usePrefs.setState({ uiMode: 'standard' }));
    const id = add(1);
    mockDb
      .insert(sync_issues)
      .values({
        table_name: 'items',
        row_id: id,
        kind: 'rejected',
        code: 'plan_required',
        created_at: 'x',
      })
      .run();
    await render(<ItemsScreen />);
    expect(button(/^Thing 1, .*Not backed up$/)).toBeOnTheScreen();
  });
});
