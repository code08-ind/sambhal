import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { usePlan } from '@/features/plans/model';
import { router } from 'expo-router';
import { useSession } from '@/auth/session';
import { profiles, vault_members, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { ReminderSettingsScreen } from '@/features/settings/ReminderSettingsScreen';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { handleReminderResponse } from '@/reminders/ReminderHost';
import { getReminderSettings } from '@/reminders/settings';
import { useSnoozes } from '@/reminders/snoozes';
import { memoryDb } from '@/test/memoryDb';
import { seedRenewals, VAULT } from '@/test/renewalSeed';
import { useToast } from '@/ui';
import { getRenewal, listRenewals } from '../model';
import { RenewalDetailScreen } from '../RenewalDetailScreen';
import { RenewalFormScreen } from '../RenewalFormScreen';
import { RenewalsScreen } from '../RenewalsScreen';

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
  useNavigation: () => ({ reset: jest.fn() }),
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/sync/runner', () => ({ useSyncRunner: jest.fn(), syncNow: jest.fn() }));

const TODAY = '2026-12-05';
const USER = '11111111-1111-4111-8111-111111111111';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

async function inLanguage(language: 'en' | 'hi') {
  await act(async () => {
    await i18n.changeLanguage(language);
  });
}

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
    .values({ id: USER, display_name: 'Amit', ...stamp } as never)
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  useSnoozes.getState().clear();
  useToast.setState({ toast: null });
  await inLanguage('en');
});

describe('Renewals list', () => {
  it("shows the designs' renewals by month", async () => {
    seedRenewals(mockDb, makeId);
    await render(<RenewalsScreen />);
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual([
      'Renewals',
      'December 2026',
      'January 2027',
      'Later',
    ]);
    expect(
      screen.getByRole('button', {
        name: 'Car insurance, Honda City · ACKO, in 11 days, 16 Dec 2026',
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^RO purifier service, Kent · every 6 months, 16 Dec/ }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Netflix, monthly, 20 Jan 2027/ }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Passport, Amit, expires 3 Feb 2031/ }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Feb 2031')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Car insurance/ }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/renewals/[id]',
      params: { id: expect.any(String) },
    });
  });

  it('suggests renewals from What do you own when empty', async () => {
    usePrefs.setState({ ownedTypes: ['car', 'health_insurance'] });
    await render(<RenewalsScreen />);
    expect(screen.getByText('No renewals yet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'PUC certificate' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/renewals/new',
      params: { kind: 'puc' },
    });
    expect(screen.getByRole('checkbox', { name: 'Health insurance' })).toBeOnTheScreen();
  });

  it('reads in Hindi', async () => {
    seedRenewals(mockDb, makeId);
    await inLanguage('hi');
    await render(<RenewalsScreen />);
    expect(screen.getByText('दिसंबर 2026')).toBeOnTheScreen();
    expect(screen.getAllByText('11 दिन में').length).toBe(2);
  });
});

describe('Add renewal', () => {
  afterEach(() => usePlan.setState({ status: null }));
  const onPlan = (plan: 'free' | 'plus') =>
    usePlan.setState({
      status: { plan } as NonNullable<ReturnType<typeof usePlan.getState>['status']>,
    });

  it('says so when the free plan has no room, before anything is typed', async () => {
    seedRenewals(mockDb, makeId);
    await render(<RenewalFormScreen />);
    expect(screen.getByText('The Free plan has 5 renewals')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Name')).toBeNull();
  });

  it("a full free plan can still add to somebody else's family, not to its own things", async () => {
    seedRenewals(mockDb, makeId);
    const stamp = { created_at: 'x', updated_at: 'x', server_seq: 1 };
    const [FAM, PAPA] = [makeId(), makeId()];
    mockDb
      .insert(vaults)
      .values({ id: FAM, kind: 'family', name: 'Garg', owner_id: PAPA, ...stamp })
      .run();
    mockDb
      .insert(vault_members)
      .values([
        { vault_id: FAM, user_id: PAPA, role: 'owner', joined_at: 'x', updated_at: 'x' },
        { vault_id: FAM, user_id: USER, role: 'member', joined_at: 'x', updated_at: 'x' },
      ])
      .run();
    await render(<RenewalFormScreen />);
    const before = listRenewals(mockDb, TODAY).length;
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Gym');
    await fireEvent.press(screen.getByRole('button', { name: /^Next due date, / }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save renewal' }));
    expect(useToast.getState().toast?.message).toBe('The Free plan has 5 renewals');
    expect(listRenewals(mockDb, TODAY)).toHaveLength(before);

    await fireEvent.press(screen.getByRole('radio', { name: 'Garg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save renewal' }));
    expect(listRenewals(mockDb, TODAY)).toHaveLength(before + 1);
  });

  it('saves car insurance linked to the car, yearly, with default reminders', async () => {
    const ids = seedRenewals(mockDb, makeId);
    onPlan('plus'); // the seed has more than the free plan does
    await render(<RenewalFormScreen itemId={ids.car} />);
    expect(screen.getByRole('radio', { name: 'Vehicle insurance' })).toBeChecked();
    expect(
      screen.getByRole('button', { name: 'For, Honda City · MH 12 AB 3456' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Years' })).toBeChecked(); // insurance repeats yearly
    expect(screen.getByText('15 days')).toBeOnTheScreen(); // insurance defaults: 15, 3, on the day
    expect(screen.getByText('On the day')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Name'), 'Bike insurance');
    await fireEvent.changeText(screen.getByLabelText('Provider'), 'ACKO');
    await fireEvent.changeText(screen.getByLabelText('Premium'), '3,450');
    await fireEvent.press(screen.getByRole('button', { name: 'Save renewal' }));
    expect(screen.getByRole('alert')).toBeOnTheScreen(); // no due date yet
  });

  it('switches to one time and to PUC every 6 months', async () => {
    await render(<RenewalFormScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'PUC' }));
    expect(screen.getByRole('radio', { name: 'Months' })).toBeChecked();
    expect(screen.getByRole('adjustable', { name: 'Repeat every 6' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'One time' }));
    expect(screen.queryByRole('radio', { name: 'Months' })).toBeNull();
  });
});

describe('Renewal Detail', () => {
  it('shows days to go, details, reminders and history', async () => {
    const ids = seedRenewals(mockDb, makeId);
    await render(<RenewalDetailScreen id={ids.insurance} />);
    expect(screen.getByText('Due in 11 days')).toBeOnTheScreen();
    expect(screen.getByText('11')).toBeOnTheScreen();
    expect(screen.getByText('Renews on 16 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByLabelText('Policy no.: ACK-2291-77')).toBeOnTheScreen();
    expect(screen.getByLabelText('Premium: ₹14,850')).toBeOnTheScreen();
    expect(screen.getByLabelText('Repeats: Every year')).toBeOnTheScreen();
    expect(screen.getByText('Not renewed in Sambhal yet.')).toBeOnTheScreen();
  });

  it('marks as renewed: history, next due date, undo', async () => {
    const ids = seedRenewals(mockDb, makeId);
    await render(<RenewalDetailScreen id={ids.insurance} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mark as renewed' }));
    await fireEvent.changeText(screen.getByLabelText('Amount paid'), '15,200');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(useToast.getState().toast?.message).toBe('Renewed. Next due 16 Dec 2027.');
    expect(screen.getByText('Renewed 5 Dec 2026 · ₹15,200')).toBeOnTheScreen();
    expect(getRenewal(mockDb, ids.insurance, TODAY)?.due_on).toBe('2027-12-16');
    await act(async () => useToast.getState().toast?.action?.onPress());
    expect(getRenewal(mockDb, ids.insurance, TODAY)?.due_on).toBe('2026-12-16');
  });

  it("changes this renewal's reminder timing", async () => {
    const ids = seedRenewals(mockDb, makeId);
    await render(<RenewalDetailScreen id={ids.insurance} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Edit: Reminders' }));
    expect(screen.getByText('Car insurance · due 16 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: '15 days before' })).toBeChecked();
    await fireEvent.press(screen.getByRole('switch', { name: '30 days before' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'On the day' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Custom' }));
    await fireEvent.changeText(screen.getByLabelText('Days before'), '45');
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(getRenewal(mockDb, ids.insurance, TODAY)?.reminder_offsets).toEqual([45, 30, 15, 3]);
  });

  it('"Use these for all" saves the defaults instead', async () => {
    const ids = seedRenewals(mockDb, makeId);
    await render(<RenewalDetailScreen id={ids.insurance} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Edit: Reminders' }));
    await fireEvent.press(screen.getByRole('switch', { name: '7 days before' }));
    await fireEvent.press(
      screen.getByRole('checkbox', { name: 'Use these for all insurance and PUC renewals' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(getRenewal(mockDb, ids.insurance, TODAY)?.reminder_offsets).toBeNull();
    expect(getReminderSettings(mockDb, USER).offsets.insurance).toEqual([15, 7, 3, 0]);
  });

  it('snoozes until tomorrow', async () => {
    const ids = seedRenewals(mockDb, makeId);
    await render(<RenewalDetailScreen id={ids.insurance} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Snooze' }));
    expect(Object.keys(useSnoozes.getState().at)).toEqual([`renewals:${ids.insurance}`]);
    expect(useToast.getState().toast?.message).toBe("We'll remind you tomorrow.");
  });

  it('deletes after confirming', async () => {
    const ids = seedRenewals(mockDb, makeId);
    await render(<RenewalDetailScreen id={ids.netflix} />);
    await fireEvent.press(screen.getByRole('button', { name: 'More' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete renewal' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(listRenewals(mockDb, TODAY).map((r) => r.title)).not.toContain('Netflix');
    expect(router.back).toHaveBeenCalled();
  });
});

describe('Settings - Reminders', () => {
  it('shows the default timing and saves changes to the profile', async () => {
    await render(<ReminderSettingsScreen />);
    const warranty = screen.getByRole('button', { name: 'Edit: Warranty' });
    expect(warranty).toBeOnTheScreen();
    expect(screen.getByText('2 days')).toBeOnTheScreen(); // return window
    // Who in the family gets them is set there, for each person
    expect(
      screen.getByRole('button', { name: 'Family reminders, Set in Family' }),
    ).toBeOnTheScreen();
    await fireEvent.press(warranty);
    await fireEvent.press(screen.getByRole('switch', { name: '15 days before' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(getReminderSettings(mockDb, USER).offsets.warranty).toEqual([30, 15, 7, 1]);
    expect(screen.queryByRole('checkbox')).toBeNull(); // no "Use these for all" here
  });

  it('reads in Hindi', async () => {
    await inLanguage('hi');
    await render(<ReminderSettingsScreen />);
    expect(screen.getByText('शांत समय')).toBeOnTheScreen();
    expect(
      within(screen.getByRole('button', { name: 'से, रात 9:00' })).getByText('रात 9:00'),
    ).toBeOnTheScreen();
  });
});

describe('Tapping a reminder', () => {
  it('opens the renewal, marks it renewed, or snoozes it', async () => {
    const ids = seedRenewals(mockDb, makeId);
    const data = { url: `/renewals/${ids.insurance}`, table: 'renewals', id: ids.insurance };
    handleReminderResponse('open', data, USER);
    expect(router.push).toHaveBeenLastCalledWith(`/renewals/${ids.insurance}`);
    handleReminderResponse('snooze', data, USER);
    expect(useSnoozes.getState().at[`renewals:${ids.insurance}`]).toMatch(/T09:00$/);
    handleReminderResponse('renew', data, USER);
    expect(getRenewal(mockDb, ids.insurance, TODAY)?.history).toHaveLength(1);
  });
});
