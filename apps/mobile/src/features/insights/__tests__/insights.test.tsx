import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { createItem, setItemStatus } from '@/features/items/model';
import i18n from '@/lib/i18n';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { InsightsScreen } from '../InsightsScreen';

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
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true } }));

const USER = '11111111-1111-4111-8111-111111111111';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

beforeEach(async () => {
  n = 0;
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
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('shows spending and coverage, and narrows to this year', async () => {
  const ids = seedHome(mockDb, makeId); // 32,990 and 1,499 in 2026, 24,900 in 2024, the AC unpriced
  setItemStatus(mockDb, ids.earbuds, 'sold');
  await render(<InsightsScreen />);
  expect(screen.getByText('₹59,389')).toBeOnTheScreen();
  expect(screen.getByText('on 3 things')).toBeOnTheScreen();
  expect(screen.getByText(/^Includes things you sold/)).toBeOnTheScreen();
  expect(screen.getByText(/no price, so/)).toBeOnTheScreen();
  expect(screen.getByText('Appliances: 97% of your spending.')).toBeOnTheScreen();
  expect(screen.getByLabelText('2025, ₹0')).toBeOnTheScreen();
  expect(screen.getByText('You spent the most in 2026: ₹34,489.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Croma, ₹57,890')).toBeOnTheScreen();
  expect(screen.getByLabelText('Expiring, 1')).toBeOnTheScreen();
  expect(screen.getByText('2 of 4 things are covered today.')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('radio', { name: 'This year' }));
  expect(screen.getByText('on 2 things')).toBeOnTheScreen();
  expect(screen.queryByText('By year')).toBeNull();
  expect(screen.getByText('2 of 4 things are covered today.')).toBeOnTheScreen();
});

it('says what to do when nothing has a price', async () => {
  createItem(mockDb, VAULT, { name: 'Lamp', category: 'other' }, makeId);
  await render(<InsightsScreen />);
  expect(screen.getByText(/^Add prices to your things/)).toBeOnTheScreen();
  expect(screen.getByLabelText('No warranty, 1')).toBeOnTheScreen();
});
