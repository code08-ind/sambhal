import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useSession } from '@/auth/session';
import { profiles, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { CalendarScreen, monthGrid } from '@/features/calendar/CalendarScreen';
import { search } from '@/features/search/model';
import { SearchScreen } from '@/features/search/SearchScreen';
import i18n from '@/lib/i18n';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { agenda, needsAttention } from '../agenda';
import { HomeScreen } from '../HomeScreen';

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
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));

const TODAY = '2026-12-05';
const USER = '11111111-1111-4111-8111-111111111111';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

beforeEach(async () => {
  jest.clearAllMocks();
  n = 0;
  mockDb = memoryDb();
  const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
  mockDb
    .insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: USER, ...stamp })
    .run();
  mockDb
    .insert(profiles)
    .values({ id: USER, display_name: 'Amit Kumar', ...stamp } as never)
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('agenda', () => {
  it('lists what needs attention, most pressing first', () => {
    seedHome(mockDb, makeId);
    const list = needsAttention(agenda(mockDb, TODAY));
    expect(list.map((e) => [e.kind, e.daysLeft])).toEqual([
      ['return', 0],
      ['renewal', 11],
      ['renewal', 11],
      ['renewal', 11],
      ['coverage', 20],
    ]);
  });
});

describe('Home', () => {
  it('shows the greeting, totals, attention list and week', async () => {
    seedHome(mockDb, makeId);
    await render(<HomeScreen />);
    expect(screen.getByText('Namaste, Amit')).toBeOnTheScreen();
    // Washer and fridge are covered; the AC's warranty ended; earbuds only have a return window
    expect(
      screen.getByRole('button', {
        name: /Your things, covered: 2 things protected, ₹59,389 total value/,
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Expiring soon: 1, within 30 days' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Renewals due: 3, this month' })).toBeOnTheScreen();
    expect(screen.getByText('Needs attention (5)')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Return window closes today, boAt Airdopes · Amazon' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Car insurance renews in 11 days, Honda City · ACKO' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sat 5, 1 due' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Return window closes today/ }));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/items\//));
  });

  it('reads in Hindi', async () => {
    seedHome(mockDb, makeId);
    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    await render(<HomeScreen />);
    expect(screen.getByText('इस हफ़्ते')).toBeOnTheScreen();
    expect(screen.getByText('वापसी का आख़िरी दिन आज')).toBeOnTheScreen();
  });
});

describe('Calendar', () => {
  it('lays out December 2026 from Tuesday 1st', () => {
    const grid = monthGrid('2026-12');
    expect(grid.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(grid).toHaveLength(35);
  });

  it("shows a day's renewals and the list view", async () => {
    seedHome(mockDb, makeId);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('button', { name: '16 Dec 2026, 3 due' }));
    expect(screen.getByText('Due on 16 Dec')).toBeOnTheScreen();
    expect(screen.getByText('3 items')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Car insurance renewal, Honda City · ACKO/ }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'List' }));
    expect(screen.getByText('Today · Sat 5 Dec')).toBeOnTheScreen();
    expect(screen.getByText('Fri 25 Dec')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: /^Samsung 253L Fridge warranty ends, Croma · 20 days left/,
      }),
    ).toBeOnTheScreen();
  });
});

describe('Search', () => {
  it('finds items, bill text and renewals offline', () => {
    seedHome(mockDb, makeId);
    const r = search(mockDb, 'samsung', TODAY);
    expect(r.items.map((i) => i.name)).toEqual(['Samsung 253L Fridge']);
    expect(r.documents).toEqual([expect.objectContaining({ word: 'SAMSUNG', store: 'Croma' })]);
    expect(search(mockDb, 'acko', TODAY).renewals.map((x) => x.title)).toEqual(['Car insurance']);
    expect(search(mockDb, '405kw', TODAY).items.map((i) => i.name)).toEqual(['LG Washing Machine']);
  });

  it('shows results and no results', async () => {
    seedHome(mockDb, makeId);
    await render(<SearchScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search'), 'samsung');
    expect(screen.getByText('Items (1)')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Croma Invoice · found "SAMSUNG" in bill text' }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Renewals' }));
    expect(screen.getByText('Nothing found for "samsung"')).toBeOnTheScreen();
  });
});
