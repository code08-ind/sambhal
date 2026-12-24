import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { localToday } from '@sambhal/shared';
import { useSession } from '@/auth/session';
import { outbox, profiles, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { compareVersions, notifyAt, updateState } from '@/features/update/update';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { buildCsv, csvCell } from '../exportData';
import { SettingsScreen } from '../SettingsScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('expo-router', () => ({
  useNavigation: () => ({ reset: jest.fn() }),
  router: { back: jest.fn(), canGoBack: () => true, push: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('../SignOutSection', () => ({ SignOutSection: () => null }));

const USER = '11111111-1111-4111-8111-111111111111';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const release = (latest: string, minSupported: string) => ({
  latest,
  minSupported,
  notesEn: '',
  notesHi: '',
  storeUrl: null,
});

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
  useSession.setState({ session: null, ready: true });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  usePrefs.setState({ theme: 'system', uiMode: 'standard', language: null });
});

describe('Settings', () => {
  it('switches language from its sheet, and remembers it', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Language, English' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'हिंदी' }));
    expect(screen.getAllByRole('header')[0]).toHaveTextContent('सेटिंग्स');
    expect(usePrefs.getState().language).toBe('hi');
  });

  it('changes mode and theme', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mode, Standard' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Simple' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Theme, System' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(usePrefs.getState()).toMatchObject({ theme: 'dark', uiMode: 'simple' });
  });

  it('shows account rows when signed in', async () => {
    useSession.setState({
      session: { user: { id: USER, email: 'amit.k@gmail.com' } } as never,
      ready: true,
    });
    await render(<SettingsScreen />);
    expect(screen.getByRole('button', { name: 'App lock, Off' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send feedback' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeOnTheScreen();
  });
});

describe('Your name', () => {
  it('is changed from the account card, and syncs', async () => {
    mockDb
      .insert(profiles)
      .values({
        id: USER,
        display_name: 'amit.k',
        created_at: 'x',
        updated_at: 'x',
        server_seq: 1,
      })
      .run();
    useSession.setState({
      session: { user: { id: USER, email: 'amit.k@gmail.com' } } as never,
      ready: true,
    });
    await render(<SettingsScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Your account: amit.k, amit.k@gmail.com' }),
    );
    await fireEvent.changeText(screen.getByLabelText('Your name'), '  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Write your name.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Your name'), ' Amit  Garg ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      screen.getByRole('button', { name: 'Your account: Amit Garg, amit.k@gmail.com' }),
    ).toBeOnTheScreen();
    expect(mockDb.select().from(outbox).all()).toMatchObject([{ table_name: 'profiles' }]);
  });
});

describe('Export', () => {
  it('writes a safe CSV with items and renewals', () => {
    seedHome(mockDb, makeId);
    const csv = buildCsv(mockDb, localToday(), { includeArchived: false });
    expect(csv.startsWith('﻿type,name,')).toBe(true);
    expect(csv).toContain(
      'item,LG Washing Machine,appliance,LG,FHM1408BDL,405KWXY01234,Croma,2026-11-28,32990.00',
    );
    expect(csv).toContain('renewal,Car insurance,vehicle_insurance');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });
});

describe('Update available', () => {
  it('compares versions and decides what to show', () => {
    expect(compareVersions('1.2.10', '1.2.9')).toBe(1);
    expect(updateState(release('1.1.0', '0.1.0'), '0.1.0')).toBe('available');
    expect(updateState(release('1.1.0', '1.0.0'), '0.1.0')).toBe('required');
    expect(updateState(release('0.1.0', '0.1.0'), '0.1.0')).toBe('none');
  });

  it('waits until quiet hours end to notify', () => {
    expect(notifyAt(new Date(2026, 11, 5, 14, 0), '21:00', '08:00')).toBeNull();
    expect(notifyAt(new Date(2026, 11, 5, 23, 0), '21:00', '08:00')).toBe('2026-12-06T08:00');
    expect(notifyAt(new Date(2026, 11, 5, 6, 0), '21:00', '08:00')).toBe('2026-12-05T08:00');
  });
});
