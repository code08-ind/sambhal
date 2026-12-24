import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { Db } from '@/db/types';
import { openUrl } from '@/features/claims/native';
import { tell } from '@/features/feedback/model';
import { supabase } from '@/lib/supabase';
import { memoryDb } from '@/test/memoryDb';
import { ServiceCentresScreen } from '../ServiceCentresScreen';
import {
  brandsWithNumbers,
  careOf,
  isTollFree,
  refreshServiceCentres,
  type ServiceCentre,
  telUrl,
  useServiceCentres,
} from '../store';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('@/features/claims/native', () => ({ openUrl: jest.fn(async () => true) }));
jest.mock('@/features/feedback/model', () => ({ tell: jest.fn(async () => undefined) }));

const row = (brand: string, more: Partial<ServiceCentre> = {}): ServiceCentre => ({
  id: 1,
  brand,
  city: null,
  name: null,
  address: null,
  phone: '1800 000 0000',
  whatsapp: null,
  url: 'https://example.com',
  verified_at: '2026-12-02',
  ...more,
});
const press = async (role: 'button' | 'radio', name: string | RegExp) =>
  act(async () => void fireEvent.press(screen.getByRole(role, { name })));
const open = jest.mocked(openUrl);

beforeEach(() => {
  jest.clearAllMocks();
  mockDb = memoryDb();
  useServiceCentres.setState({
    checkedAt: Date.now(),
    rows: [
      row('LG', { whatsapp: '919800000000' }),
      row('Samsung', { phone: '080 0000 0000' }),
      row('LG', { id: 3, city: 'Delhi', name: 'LG Lajpat Nagar', address: 'Ring Road' }),
      row('LG', { id: 4, city: 'Pune', name: 'LG Kothrud' }),
    ],
  });
});

it('calls, writes, and shows the centres of the city picked', async () => {
  await render(<ServiceCentresScreen brand="lg" />);
  expect(screen.getByText('LG customer care')).toBeOnTheScreen();
  expect(screen.getByText('All India · toll free')).toBeOnTheScreen();
  expect(screen.getByText('Checked 2 Dec 2026')).toBeOnTheScreen();
  await press('button', 'Call');
  expect(open).toHaveBeenLastCalledWith('tel:18000000000');
  await press('button', 'WhatsApp');
  expect(open).toHaveBeenLastCalledWith('https://wa.me/919800000000');
  expect(screen.getByText('LG Lajpat Nagar, Delhi')).toBeOnTheScreen();
  await press('radio', 'Pune');
  expect(screen.queryByText('LG Lajpat Nagar, Delhi')).toBeNull();
  await press('button', 'On the map: LG Kothrud');
  expect(open.mock.lastCall![0]).toContain('LG%20Kothrud%2C%20Pune');

  await press('radio', 'Samsung');
  expect(screen.getByText('All India')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull();
});

it('says when a number is only from the brand’s website', async () => {
  useServiceCentres.setState({ rows: [row('LG', { verified_at: null, seen_at: '2026-12-24' })] });
  await render(<ServiceCentresScreen brand="LG" />);
  expect(screen.getByText("From LG's website, not checked by us")).toBeOnTheScreen();
  expect(screen.queryByText(/^Checked/)).toBeNull();
});

it('reports a wrong number once', async () => {
  await render(<ServiceCentresScreen brand="Samsung" />);
  await press('button', 'This number is wrong');
  expect(tell).toHaveBeenCalledWith('issue', 'Service number wrong: Samsung, 080 0000 0000');
  expect(screen.getByRole('button', { name: 'This number is wrong' })).toBeDisabled();
});

it('a brand we have not checked: the web, or asking us', async () => {
  await render(<ServiceCentresScreen brand="Orient" />);
  expect(screen.getByText("We don't have Orient's number yet")).toBeOnTheScreen();
  await press('button', 'Search the web');
  expect(open.mock.lastCall![0]).toContain('Orient%20customer%20care');
  await press('button', 'Find one on the map');
  expect(open.mock.lastCall![0]).toContain('Orient%20service%20centre');
  await press('button', 'Ask us to add it');
  expect(tell).toHaveBeenCalledWith('idea', 'Add service number: Orient');
  await fireEvent.changeText(screen.getByLabelText('Search a brand'), 'sam');
  expect(screen.getByText('Samsung customer care')).toBeOnTheScreen();
});

it('with no numbers at all, says why', async () => {
  useServiceCentres.setState({ rows: [] });
  await render(<ServiceCentresScreen />);
  expect(
    screen.getByText("We only list numbers we have checked, or seen on the brand's own website."),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Search the web' })).toBeNull();
});

it('asks the server once a day, and keeps the old list when it fails', async () => {
  const rpc = jest.mocked(supabase.rpc);
  await refreshServiceCentres();
  expect(rpc).not.toHaveBeenCalled();
  useServiceCentres.setState({ checkedAt: 0 });
  rpc.mockResolvedValue({ data: null, error: { message: 'offline' } } as never);
  await refreshServiceCentres();
  expect(useServiceCentres.getState().rows).toHaveLength(4);
  // None yet: asks again at once
  useServiceCentres.setState({ rows: [], checkedAt: Date.now() });
  rpc.mockResolvedValue({ data: [row('LG')], error: null } as never);
  await refreshServiceCentres();
  expect(useServiceCentres.getState().rows).toHaveLength(1);
});

it('puts brands at home first, and reads numbers right', () => {
  const rows = [row('Bosch'), row('Sony'), row('LG')];
  expect(brandsWithNumbers(rows, ['sony'])).toEqual(['Sony', 'Bosch', 'LG']);
  expect(careOf(rows, ' lg ')?.brand).toBe('LG');
  expect(careOf(rows, 'LG Electronics India Pvt. Ltd.')?.brand).toBe('LG');
  expect(careOf(rows, 'Bajaj Electricals')).toBeNull();
  expect(isTollFree('1800 315 9999')).toBe(true);
  expect(isTollFree('080 1800 0000')).toBe(false);
  expect(telUrl('+91 98-000 00')).toBe('tel:+919800000');
});
