import { readReminderSettings } from '@sambhal/shared';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { pickToday } from '@/test/pickToday';
import { useSession } from '@/auth/session';
import { dataChanged } from '@/data/changes';
import { coverages, items, renewals, vault_members } from '@/db/schema';
import type { Db } from '@/db/types';
import { ItemDetailScreen } from '@/features/items/ItemDetailScreen';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import {
  applyFilters,
  createItem,
  getItem,
  listItems,
  noFilters,
  saveCoverage,
} from '@/features/items/model';
import { usePlan } from '@/features/plans/model';
import { createRenewal } from '@/features/renewals/model';
import { HelpScreen } from '@/features/settings/HelpScreen';
import i18n from '@/lib/i18n';
import { wantedReminders } from '@/reminders/plan';
import { liveItemCount } from '@/sync/requeue';
import { AMIT, FAMILY, ROHAN, seedFamily, SUNITA } from '@/test/familySeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { useToast } from '@/ui';
import { EditGate } from '../EditGate';
import { FamilyScreen, LOOK_MS } from '../FamilyScreen';
import { clearHelperPhones, useHelperPhones } from '../helperPhoneStore';
import { JoinScreen } from '../JoinScreen';
import { MemberScreen } from '../MemberScreen';
import { getFamily, initials, recipientsToSave, setItemRecipients } from '../model';
import { readInviteCode } from '../server';
import { clearUnshared, getUnshared, setUnshared } from '../unsharedInvite';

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
    navigate: jest.fn(),
    dismissAll: jest.fn(),
    canGoBack: () => true,
    canDismiss: () => false,
  },
}));
const mockSync = jest.fn(async () => undefined);
jest.mock('@/sync/runner', () => ({
  syncNow: () => mockSync(),
  useSyncStatus: { getState: () => ({ running: false }) },
}));
// The server: answers by function name; `waiting` is what vault_invites returns
const mockServer = {
  answers: {} as Record<string, unknown>,
  calls: [] as [string, Record<string, unknown>][],
  waiting: [] as unknown[],
  phones: [] as unknown[],
};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      mockServer.calls.push([fn, args]);
      const a = mockServer.answers[fn];
      return a instanceof Error
        ? { data: null, error: { code: 'P0001', message: a.message } }
        : { data: a ?? null, error: null };
    },
    from: (table: string) => ({
      select: () =>
        table === 'helper_phones'
          ? Promise.resolve({ data: mockServer.phones, error: null })
          : { eq: () => ({ order: async () => ({ data: mockServer.waiting, error: null }) }) },
    }),
  },
}));

let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const signInAs = (id: string) =>
  useSession.setState({ session: { user: { id } } as never, ready: true });

function fridge(vault = FAMILY) {
  const id = createItem(mockDb, vault, { name: 'Fridge', category: 'appliance' }, makeId);
  saveCoverage(
    mockDb,
    { id, vault_id: vault },
    { kind: 'warranty', starts_on: '2026-01-01', ends_on: '2026-12-25' },
    undefined,
    makeId,
  );
  return id;
}

beforeEach(async () => {
  jest.clearAllMocks();
  n = 0;
  mockDb = memoryDb();
  mockServer.answers = {};
  mockServer.calls = [];
  mockServer.waiting = [];
  mockServer.phones = [];
  clearHelperPhones();
  signInAs(AMIT);
  useToast.setState({ toast: null });
  await act(async () => void (await i18n.changeLanguage('en')));
});

describe('family model', () => {
  it('reads the family, its owner first, and who helps whom', () => {
    seedFamily(mockDb);
    const family = getFamily(mockDb, AMIT)!;
    expect(family.members.map((m) => m.name)).toEqual(['Amit Garg', 'Sunita Garg', 'Rohan Garg']);
    expect(family.members[1]).toMatchObject({ simple: true, helper: { id: AMIT } });
    expect(family.canManage).toBe(true);
    expect(getFamily(mockDb, ROHAN)!.canManage).toBe(false);
    expect(getFamily(mockDb, 'someone else')).toBeNull();
  });

  it('makes initials in both scripts and reads codes from links', () => {
    expect([
      initials('Amit Garg'),
      initials('sunita'),
      initials('सुनीता गर्ग'),
      initials('श्रीमती विश्वकर्मा'),
      initials('amit.k'),
    ]).toEqual(['AG', 'S', 'सु', 'श्री', 'AK']);
    expect(readInviteCode(' abcde fghjk ')).toBe('ABCDE-FGHJK');
    expect(readInviteCode('https://example.com/j/ABCDE-FGHJK?x=1')).toBe('ABCDE-FGHJK');
    expect(readInviteCode('sambhal://j/ABCDE-FGHJK')).toBe('ABCDE-FGHJK');
    expect(readInviteCode('hello')).toBeNull();
  });

  it('filters by vault, and counts only vaults the user owns towards the limit', () => {
    seedFamily(mockDb, SUNITA);
    fridge();
    createItem(mockDb, VAULT, { name: 'Radio', category: 'electronics' }, makeId);
    const list = listItems(mockDb, '2026-12-05');
    const names = (vault: 'me' | 'family' | 'both') =>
      applyFilters(list, { ...noFilters, vault }).map((i) => i.name);
    expect([names('me'), names('family'), names('both').length]).toEqual([
      ['Radio'],
      ['Fridge'],
      2,
    ]);
    expect(liveItemCount(mockDb)).toBe(1);
  });

  it('reminds only the people chosen', () => {
    seedFamily(mockDb);
    const id = fridge();
    const own = createItem(mockDb, VAULT, { name: 'Mine', category: 'other' }, makeId);
    saveCoverage(
      mockDb,
      { id: own, vault_id: VAULT },
      { kind: 'warranty', starts_on: '2026-01-01', ends_on: '2026-12-25' },
    );
    const planned = (userId: string) =>
      new Set(
        wantedReminders(mockDb, {
          userId,
          settings: readReminderSettings({}, '21:00', '08:00'),
          now: '2026-12-05T10:00',
          t: i18n.t.bind(i18n),
          language: 'en',
        }).map((w) => w.url),
      );
    const url = `/items/${id}`;
    expect(planned(AMIT).has(url)).toBe(true);
    expect(planned(ROHAN).has(url)).toBe(false); // gets no family reminders
    setItemRecipients(mockDb, id, [ROHAN]);
    expect(planned(AMIT).has(url)).toBe(false);
    expect(planned(AMIT).has(`/items/${own}`)).toBe(true);
    expect(planned(ROHAN).has(url)).toBe(true);
    // A new warranty follows the item's choice
    const c = saveCoverage(
      mockDb,
      { id, vault_id: FAMILY },
      { kind: 'amc', starts_on: '2026-01-01', ends_on: '2027-12-25' },
    );
    expect(
      mockDb.select().from(coverages).where(eq(coverages.id, c)).get()?.remind_user_ids,
    ).toEqual([ROHAN]);
    const family = getFamily(mockDb, AMIT)!;
    expect(recipientsToSave(family, [SUNITA, AMIT])).toBeNull();
    expect(recipientsToSave(family, [])).toEqual([]);
  });
});

describe('Family screen', () => {
  it('needs the Family plan to make a vault, not to join one', async () => {
    mockDb = await memoryDb();
    usePlan.setState({
      status: {
        plan: 'plus',
        from_family: false,
        period: 'year',
        paid_until: null,
        renews: true,
        payment_failed: false,
      },
    });
    await render(<FamilyScreen />);
    expect(screen.getByText('A family vault comes with the Family plan')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Create a family vault' })).toBeNull();
    expect(button('Join with an invite')).toBeOnTheScreen();
    await fireEvent.press(button('See plans'));
    expect(router.push).toHaveBeenCalledWith('/plans');
    await act(() => usePlan.setState((s) => ({ status: { ...s.status!, plan: 'family' } })));
    expect(button('Create a family vault')).toBeOnTheScreen();
    await act(() => usePlan.setState({ status: null }));
  });

  it('creates a vault, and says why when it cannot', async () => {
    await render(<FamilyScreen />);
    await fireEvent.press(button('Create a family vault'));
    await fireEvent.changeText(screen.getByLabelText('Vault name'), ' Garg family ');
    mockServer.answers.vault_create = new Error('already_in_family');
    await fireEvent.press(button('Create'));
    expect(await screen.findByText('You are already in a family vault.')).toBeOnTheScreen();
    mockServer.answers.vault_create = FAMILY;
    await fireEvent.press(button('Create'));
    await waitFor(() => expect(mockSync).toHaveBeenCalled());
    expect(mockServer.calls.at(-1)).toEqual(['vault_create', { name: 'Garg family' }]);
    expect(useToast.getState().toast?.message).toContain('Garg family is ready');
  });

  it('shows members, waiting invites and what is shared', async () => {
    seedFamily(mockDb);
    fridge();
    mockServer.waiting = [{ id: 'i1', role: 'viewer', expires_at: '2026-12-12T10:00:00Z' }];
    await render(<FamilyScreen />);
    expect(screen.getByText('3 members · 1 shared item')).toBeOnTheScreen();
    expect(button('Sunita Garg, Member · Simple Mode · Helped by Amit')).toBeOnTheScreen();
    expect(await screen.findByText('Viewer · until 12 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByText('needs action')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Rohan Garg gets reminders' }));
    expect(mockServer.calls.at(-1)).toEqual([
      'vault_member_update',
      { v: FAMILY, member: ROHAN, reminders: true },
    ]);
    await fireEvent.press(button('Cancel invite'));
    await waitFor(() => expect(screen.queryByText('Pending')).toBeNull());
  });

  it('brings a new member here as soon as their invite is used', async () => {
    seedFamily(mockDb);
    mockServer.waiting = [{ id: 'i1', role: 'member', expires_at: '2026-12-12T10:00:00Z' }];
    jest.useFakeTimers();
    try {
      await render(<FamilyScreen />);
      await act(async () => void (await jest.advanceTimersByTimeAsync(LOOK_MS)));
      const before = mockSync.mock.calls.length;
      await act(async () => void (await jest.advanceTimersByTimeAsync(LOOK_MS)));
      expect(mockSync).toHaveBeenCalledTimes(before); // nothing new, nothing asked for
      mockServer.waiting = [];
      await act(async () => void (await jest.advanceTimersByTimeAsync(LOOK_MS)));
      expect(mockSync).toHaveBeenCalledTimes(before + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('also when another part of the app read the list of invites first', async () => {
    seedFamily(mockDb);
    mockServer.waiting = [{ id: 'i1', role: 'member', expires_at: '2026-12-12T10:00:00Z' }];
    await render(<FamilyScreen />);
    expect(await screen.findByText('Pending')).toBeOnTheScreen();
    const before = mockSync.mock.calls.length;
    mockServer.waiting = [];
    await act(async () => dataChanged());
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(before + 1));
  });

  it('asks an owner to hand over before leaving, and lets a member leave', async () => {
    seedFamily(mockDb);
    const view = await render(<FamilyScreen />);
    await fireEvent.press(button('Leave vault'));
    expect(screen.getByText('Choose a new owner first')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Leave' })).toBeNull();
    await view.unmount();

    signInAs(ROHAN);
    await render(<FamilyScreen />);
    expect(screen.queryByRole('button', { name: 'Invite' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rename vault' })).toBeNull();
    await fireEvent.press(button('Leave vault'));
    await fireEvent.press(button('Leave'));
    await waitFor(() => expect(mockServer.calls.at(-1)).toEqual(['vault_leave', { v: FAMILY }]));
  });

  it('invites with a code, changes its role and shares it', async () => {
    seedFamily(mockDb);
    mockServer.answers.vault_invite = {
      id: 'i1',
      code: 'ABCDE-FGHJK',
      role: 'member',
      expires_at: '2026-12-12T10:00:00Z',
    };
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<FamilyScreen />);
    await fireEvent.press(button('Invite'));
    expect(await screen.findByText('ABCDE-FGHJK')).toBeOnTheScreen();
    expect(screen.getByText(/3 of 6 places used/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Viewer' }));
    expect(mockServer.calls.at(-1)).toEqual([
      'vault_invite_role',
      { invite: 'i1', as_role: 'viewer' },
    ]);
    expect(await screen.findByText('Viewers can only look at items and bills')).toBeOnTheScreen();
    await fireEvent.press(button('Share on WhatsApp'));
    expect(decodeURIComponent(open.mock.calls[0]![0])).toContain('code: ABCDE-FGHJK');
    expect(await screen.findByText('Invite someone else')).toBeOnTheScreen();
    expect(getUnshared(FAMILY)).toBeNull();
  });

  it('shows an invite again that was not shared, even after a restart', async () => {
    seedFamily(mockDb);
    const invite = {
      id: 'i1',
      code: 'ABCDE-FGHJK',
      role: 'member' as const,
      expires_at: '2026-12-12T10:00:00Z',
    };
    setUnshared(FAMILY, invite);
    mockServer.waiting = [invite];
    await render(<FamilyScreen />);
    await fireEvent.press(button('Invite'));
    expect(await screen.findByText('ABCDE-FGHJK')).toBeOnTheScreen();
    expect(mockServer.calls).toEqual([]);
    clearUnshared();
  });
});

describe('Joining', () => {
  const invite = {
    vault_id: FAMILY,
    vault_name: 'Garg family',
    role: 'member',
    invited_by: 'Amit Garg',
    members: ['Amit Garg', 'Sunita Garg'],
    items: 52,
    state: 'open',
  };
  it('says who invited you and joins', async () => {
    mockServer.answers = { vault_invite_preview: invite, vault_join: FAMILY };
    await render(<JoinScreen code="ABCDE-FGHJK" />);
    expect(await screen.findByText('Amit invited you to Garg family')).toBeOnTheScreen();
    expect(screen.getByText('52 shared items and bills')).toBeOnTheScreen();
    await fireEvent.press(button('Join family vault'));
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith('/family'));
  });
  it('explains an invite that no longer works, and one for a second family', async () => {
    mockServer.answers.vault_invite_preview = new Error('invite_expired');
    const view = await render(<JoinScreen code="ABCDE-FGHJK" />);
    expect(
      await screen.findByText('This invite has expired. Ask for a new one.'),
    ).toBeOnTheScreen();
    await view.unmount();
    mockServer.answers.vault_invite_preview = { ...invite, state: 'other_family' };
    await render(<JoinScreen code="ABCDE-FGHJK" />);
    expect(await screen.findByText(/You are in another family vault/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Join family vault' })).toBeNull();
  });
});

describe('Member', () => {
  it('changes a role, helps with settings and removes', async () => {
    seedFamily(mockDb);
    await render(<MemberScreen id={SUNITA} />);
    await fireEvent.press(screen.getByRole('radio', { name: /^Admin/ }));
    expect(mockServer.calls.at(-1)).toEqual([
      'vault_member_update',
      { v: FAMILY, member: SUNITA, new_role: 'admin' },
    ]);
    await fireEvent.press(screen.getByRole('radio', { name: 'हिंदी' }));
    await waitFor(() =>
      expect(mockServer.calls.at(-1)).toEqual([
        'helped_settings',
        { v: FAMILY, member: SUNITA, new_language: 'hi' },
      ]),
    );
    await fireEvent.press(button('Remove from vault'));
    await fireEvent.press(button('Remove'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
  });

  it('asks before giving the vault away', async () => {
    seedFamily(mockDb);
    await render(<MemberScreen id={ROHAN} />);
    await fireEvent.press(screen.getByRole('radio', { name: /^Owner/ }));
    expect(mockServer.calls).toHaveLength(0);
    await fireEvent.press(button('Make owner'));
    await waitFor(() =>
      expect(mockServer.calls.at(-1)).toEqual([
        'vault_member_update',
        { v: FAMILY, member: ROHAN, new_role: 'owner' },
      ]),
    );
  });

  it('lets a helped person see and end it, and shows no controls over others', async () => {
    seedFamily(mockDb, SUNITA);
    signInAs(SUNITA);
    const view = await render(<MemberScreen id={SUNITA} />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Amit helps with your settings' }));
    expect(mockServer.calls.at(-1)).toEqual([
      'vault_member_update',
      { v: FAMILY, member: SUNITA, helped: false },
    ]);
    await view.unmount();
    await render(<MemberScreen id={ROHAN} />);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove from vault' })).toBeNull();
  });

  it('Help asks the helper', async () => {
    seedFamily(mockDb, SUNITA);
    signInAs(SUNITA);
    await render(<HelpScreen tab />);
    expect(button('Ask Amit for help. Send a message')).toBeOnTheScreen();
  });

  const row = (helper_id: string) => ({
    vault_id: FAMILY,
    member_id: SUNITA,
    helper_id,
    phone: '+919876543210',
  });

  it('Help calls the helper who gave a number, also offline', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    seedFamily(mockDb, SUNITA);
    signInAs(SUNITA);
    mockServer.phones = [row(AMIT)];
    const view = await render(<HelpScreen tab />);
    await fireEvent.press(await screen.findByRole('button', { name: /^Call Amit/ }));
    expect(open).toHaveBeenLastCalledWith('tel:+919876543210');
    await view.unmount();
    mockServer.phones = null as never;
    await render(<HelpScreen tab />);
    expect(button(/^Call Amit/)).toBeOnTheScreen();
  });

  it('never calls a helper from before', async () => {
    seedFamily(mockDb, SUNITA);
    signInAs(SUNITA);
    mockServer.phones = [row(ROHAN)];
    await render(<HelpScreen tab />);
    await waitFor(() => expect(useHelperPhones.getState().rows).toHaveLength(1));
    expect(button(/^Ask Amit for help/)).toBeOnTheScreen();
  });

  it('a helper adds, checks and removes their number', async () => {
    seedFamily(mockDb);
    await render(<MemberScreen id={SUNITA} />);
    await fireEvent.press(button('Let Sunita call you Add your mobile number'));
    expect(screen.queryByRole('button', { name: 'Remove my number' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Your mobile number'), '12345');
    await fireEvent.press(button('Save'));
    expect(screen.getByText('Enter a 10-digit Indian mobile number.')).toBeOnTheScreen();
    expect(mockServer.calls).toHaveLength(0);
    mockServer.phones = [row(AMIT)];
    await fireEvent.changeText(screen.getByLabelText('Your mobile number'), '098765 43210');
    await fireEvent.press(button('Save'));
    expect(mockServer.calls.at(-1)).toEqual([
      'helper_phone_set',
      { v: FAMILY, member: SUNITA, number: '+919876543210' },
    ]);
    mockServer.phones = [];
    await fireEvent.press(await screen.findByRole('button', { name: /\+91 98765 43210/ }));
    await fireEvent.press(button('Remove my number'));
    expect(mockServer.calls.at(-1)).toEqual([
      'helper_phone_set',
      { v: FAMILY, member: SUNITA, number: null },
    ]);
    await screen.findByText('Add your mobile number');
  });

  it('only the helper is offered it', async () => {
    seedFamily(mockDb, ROHAN);
    signInAs(ROHAN);
    await render(<MemberScreen id={SUNITA} />);
    expect(screen.queryByText('Let Sunita call you')).toBeNull();
  });
});

describe('Items in the family vault', () => {
  it('moves an item once it is backed up', async () => {
    seedFamily(mockDb);
    const id = fridge(VAULT);
    await render(<ItemDetailScreen id={id} />);
    await fireEvent.press(button('More'));
    await fireEvent.press(button('Move to family vault'));
    expect(screen.getByRole('radio', { name: /^Garg family/ })).toBeChecked();
    await fireEvent.press(button('Move'));
    expect(await screen.findByText('Connect to the internet and try again.')).toBeOnTheScreen();
    mockDb.update(items).set({ server_seq: 5 }).run();
    await fireEvent.press(button('Move'));
    await waitFor(() =>
      expect(mockServer.calls.at(-1)).toEqual(['item_move', { item: id, to_vault: FAMILY }]),
    );
  });

  it('saves who gets reminders', async () => {
    seedFamily(mockDb);
    const id = fridge();
    await render(<ItemDetailScreen id={id} />);
    await fireEvent.press(button('Reminds: You, Sunita'));
    await fireEvent.press(screen.getByRole('checkbox', { name: /^Sunita Garg/ }));
    await fireEvent.press(button('Save'));
    expect(getItem(mockDb, id, '2026-12-05')!.lead!.remind_user_ids).toEqual([AMIT]);
    expect(button('Reminds: You')).toBeOnTheScreen();
  });

  it('a viewer can look but not change', async () => {
    seedFamily(mockDb, ROHAN);
    signInAs(ROHAN);
    const id = fridge();
    await render(<ItemDetailScreen id={id} />);
    expect(screen.getByText('You can view this, but not change it.')).toBeOnTheScreen();
    for (const name of ['More', 'Claim warranty', 'Add coverage', 'Add a bill or photo'])
      expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('a viewer who opens a form by a link is told why not', async () => {
    seedFamily(mockDb, ROHAN);
    signInAs(ROHAN);
    const [theirs, own] = [fridge(), fridge(VAULT)];
    const view = await render(
      <EditGate kind="item" id={theirs}>
        <ItemFormScreen itemId={theirs} />
      </EditGate>,
    );
    expect(screen.getByText('You can view this, but not change it.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await view.unmount();
    await render(
      <EditGate kind="item" id={own}>
        <ItemFormScreen itemId={own} />
      </EditGate>,
    );
    expect(button('Save')).toBeOnTheScreen();
  });

  it('a new item goes to the vault picked', async () => {
    seedFamily(mockDb);
    await render(<ItemFormScreen />);
    await fireEvent.changeText(screen.getByLabelText(/What is it/), 'Geyser');
    await pickToday();
    await fireEvent.press(screen.getByRole('radio', { name: 'Garg family' }));
    await fireEvent.press(button('Save'));
    expect(mockDb.select().from(items).get()?.vault_id).toBe(FAMILY);
  });

  it('re-reads the family after a sync', async () => {
    seedFamily(mockDb);
    createRenewal(mockDb, FAMILY, {
      kind: 'puc',
      title: 'PUC',
      due_on: '2026-12-20',
      repeat: null,
    });
    expect(mockDb.select().from(renewals).get()?.vault_id).toBe(FAMILY);
    await render(<FamilyScreen />);
    mockDb
      .update(vault_members)
      .set({ deleted_at: 'x' })
      .where(eq(vault_members.user_id, ROHAN))
      .run();
    await act(async () => dataChanged());
    expect(screen.queryByText('Rohan Garg')).toBeNull();
  });
});
