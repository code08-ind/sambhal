// App lock, Privacy, Export, Sign out and Delete account
import { addDocument } from '@/features/capture/documents';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { authenticateAsync, getEnrolledLevelAsync } from 'expo-local-authentication';
import { useSession } from '@/auth/session';
import { signOut } from '@/auth/signOut';
import { vault_members, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { createItem, setArchived } from '@/features/items/model';
import i18n from '@/lib/i18n';
import { callFunction } from '@/lib/functions';
import { usePrefs } from '@/prefs/store';
import { pendingCount } from '@/sync/local';
import { syncNow } from '@/sync/runner';
import { memoryDb } from '@/test/memoryDb';
import { useToast } from '@/ui';
import { AppLockScreen } from '../AppLockScreen';
import { DeleteAccountDialog } from '../DeleteAccountDialog';
import { ExportScreen } from '../ExportScreen';
import * as exporting from '../exportNative';
import { PrivacyScreen } from '../PrivacyScreen';
import { SignOutSection } from '../SignOutSection';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
const mockReset = jest.fn();
const onlyWelcome = {
  key: 'root',
  stale: false,
  routeNames: ['welcome', 'settings'],
  index: 0,
  routes: [{ name: 'welcome' }],
};
jest.mock('expo-router', () => ({
  // As in the app: Settings has its own stack, inside the one with Welcome
  useNavigation: () => ({
    getState: () => ({ routeNames: ['index', 'privacy'] }),
    getParent: () => ({
      getState: () => ({ key: 'root', stale: false, routeNames: ['welcome', 'settings'] }),
      reset: mockReset,
    }),
  }),
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('@/sync/local', () => ({
  ...jest.requireActual('@/sync/local'),
  pendingCount: jest.fn(() => 0),
}));
jest.mock('@/auth/signOut', () => ({ signOut: jest.fn(async () => undefined) }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('../exportNative', () => ({ shareCsv: jest.fn(), sharePdfHtml: jest.fn() }));
jest.mock('@/features/capture/native', () => ({
  deleteKeptFiles: jest.fn(),
  deleteKept: jest.fn(),
  keptFile: () => null,
  fileExists: () => true,
}));
const mockInsert = jest.fn();
const mockRows = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      insert: mockInsert,
      select: () => ({ eq: () => ({ order: mockRows }) }),
    }),
  },
}));

const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
const FAMILY = '33333333-3333-4333-8333-333333333333';
const press = (role: 'button' | 'switch' | 'radio' | 'checkbox', name: string | RegExp) =>
  fireEvent.press(screen.getByRole(role, { name }));
// The button on the page stays behind its sheet
const pressLast = (name: RegExp) =>
  fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
const toastText = () => useToast.getState().toast?.message;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(pendingCount).mockReturnValue(0);
  jest.mocked(getEnrolledLevelAsync).mockResolvedValue(2);
  jest.mocked(authenticateAsync).mockResolvedValue({ success: true } as never);
  mockInsert.mockResolvedValue({ error: null });
  mockRows.mockResolvedValue({ data: [], error: null });
  mockDb = memoryDb();
  const stamp = { owner_id: USER, created_at: 'x', updated_at: 'x', server_seq: 1 };
  mockDb
    .insert(vaults)
    .values([
      { id: VAULT, kind: 'personal', name: 'Me', ...stamp },
      { id: FAMILY, kind: 'family', name: 'Garg family', ...stamp },
    ])
    .run();
  mockDb
    .insert(vault_members)
    .values({
      vault_id: FAMILY,
      user_id: USER,
      role: 'owner',
      joined_at: 'x',
      created_at: 'x',
      updated_at: 'x',
      server_seq: 1,
    } as never)
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  useToast.setState({ toast: null });
  usePrefs.setState({
    consents: {},
    appLock: { enabled: false, after: 5, hideInRecents: false },
  });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('App lock', () => {
  const on = () =>
    usePrefs.setState({ appLock: { enabled: true, after: 5, hideInRecents: false } });

  it('turns on only after unlocking, then offers when to lock', async () => {
    jest.mocked(authenticateAsync).mockResolvedValueOnce({ success: false } as never);
    await render(<AppLockScreen />);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(false);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(true);
    expect(screen.getByRole('radio', { name: '5 minutes' })).toBeChecked();
    await press('radio', 'Right away');
    await press('switch', 'Hide screen in recent apps');
    expect(usePrefs.getState().appLock).toEqual({ enabled: true, after: 0, hideInRecents: true });
  });

  it('asks for a screen lock on the phone first', async () => {
    jest.mocked(getEnrolledLevelAsync).mockResolvedValue(0);
    await render(<AppLockScreen />);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(false);
    expect(toastText()).toMatch(/Set a screen lock/);
  });

  it('cannot be turned off by somebody who cannot unlock the phone', async () => {
    on();
    jest.mocked(authenticateAsync).mockResolvedValueOnce({ success: false } as never);
    await render(<AppLockScreen />);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(true);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(false);
  });

  it('stays on when the phone does not answer', async () => {
    on();
    jest.mocked(getEnrolledLevelAsync).mockRejectedValue(new Error('busy'));
    jest.mocked(authenticateAsync).mockRejectedValue(new Error('busy'));
    await render(<AppLockScreen />);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(true);
  });

  it('can still be turned off when the phone has no screen lock any more', async () => {
    on();
    jest.mocked(getEnrolledLevelAsync).mockResolvedValue(0);
    await render(<AppLockScreen />);
    await press('switch', 'Lock Sambhal');
    expect(usePrefs.getState().appLock.enabled).toBe(false);
  });
});

describe('Privacy and consents', () => {
  it('shows the latest choice of each kind, and saves a new one', async () => {
    mockRows.mockResolvedValue({
      data: [
        { purpose: 'ai_processing', granted: true }, // newest first
        { purpose: 'ai_processing', granted: false },
      ],
      error: null,
    });
    await render(<PrivacyScreen />);
    expect(screen.getByRole('switch', { name: 'AI reading' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Usage analytics' })).not.toBeChecked();
    await press('switch', 'Usage analytics');
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: USER, purpose: 'analytics', granted: true }),
    );
    expect(screen.getByRole('switch', { name: 'Usage analytics' })).toBeChecked();
  });

  it('does not pretend a choice was saved when it was not', async () => {
    mockInsert.mockResolvedValue({ error: { message: 'offline' } });
    await render(<PrivacyScreen />);
    await press('switch', 'AI reading');
    expect(screen.getByRole('switch', { name: 'AI reading' })).not.toBeChecked();
    expect(toastText()).toMatch(/Couldn't save/);
  });

  it('keeps what the phone knows when the server cannot be asked', async () => {
    usePrefs.setState({ consents: { email_ingest: true } });
    mockRows.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await render(<PrivacyScreen />);
    expect(screen.getByRole('switch', { name: 'Bill forwarding' })).toBeChecked();
  });
});

describe('Export', () => {
  beforeEach(() => {
    createItem(mockDb, VAULT, { name: 'My <Fridge>', category: 'appliance' });
    createItem(mockDb, FAMILY, { name: 'Family TV', category: 'electronics' });
    setArchived(mockDb, createItem(mockDb, VAULT, { name: 'Old Radio', category: 'other' }), true);
  });

  it('makes a PDF or a CSV, with only what was chosen', async () => {
    await render(<ExportScreen />);
    await press('button', 'Export');
    const [html] = jest.mocked(exporting.sharePdfHtml).mock.calls[0]!;
    expect(html).toContain('My &lt;Fridge&gt;');
    expect(html).toContain('Family TV');
    expect(html).not.toContain('Old Radio');

    await press('radio', /^CSV spreadsheet/);
    await press('switch', 'Include archived items');
    await press('switch', 'Include family vault items');
    await press('button', 'Export');
    const [csv] = jest.mocked(exporting.shareCsv).mock.calls[0]!;
    expect(csv).toContain('Old Radio');
    expect(csv).not.toContain('Family TV');
    expect(screen.getByRole('radio', { name: /^Full backup/ })).toBeEnabled(); // export.test.tsx
  });

  it('says when the file could not be made', async () => {
    jest.mocked(exporting.sharePdfHtml).mockRejectedValueOnce(new Error('no space'));
    await render(<ExportScreen />);
    await press('button', 'Export');
    expect(toastText()).toMatch(/Couldn't make the file/);
  });
});

describe('Sign out', () => {
  it('backs up first, then signs out', async () => {
    await render(<SignOutSection />);
    await press('button', /^Sign out/);
    expect(signOut).not.toHaveBeenCalled();
    await pressLast(/^Sign out/);
    expect(syncNow).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
    expect(mockReset).toHaveBeenCalledWith(onlyWelcome);
  });

  it('warns before losing changes that are not backed up, and that files stay', async () => {
    const fridge = createItem(mockDb, VAULT, { name: 'Fridge', category: 'appliance' });
    addDocument(mockDb, {
      vaultId: VAULT,
      itemId: fridge,
      sha: 's',
      mime: 'application/pdf',
      bytes: 1,
      pages: 1,
      source: 'scan',
      localUri: 'file:///bill.pdf',
    });
    jest.mocked(pendingCount).mockReturnValue(3);
    await render(<SignOutSection />);
    await press('button', /^Sign out/);
    expect(screen.getByText(i18n.t('auth.filesStay'))).toBeOnTheScreen();
    await pressLast(/^Sign out/);
    expect(signOut).not.toHaveBeenCalled();
    expect(screen.getByText(i18n.t('auth.pendingWarning', { count: 3 }))).toBeOnTheScreen();
    await press('button', i18n.t('auth.signOutAnyway'));
    expect(signOut).toHaveBeenCalled();
  });
});

describe('Delete account', () => {
  const confirm = () => screen.getByRole('button', { name: 'Delete account' });

  it('needs the tick and the word, then clears the phone', async () => {
    createItem(mockDb, VAULT, { name: 'Fridge', category: 'appliance' });
    createItem(mockDb, FAMILY, { name: 'Family TV', category: 'electronics' });
    jest.mocked(callFunction).mockResolvedValue({ ok: true } as never);
    await render(<DeleteAccountDialog onClose={jest.fn()} />);
    expect(screen.getByText(/permanently deletes your 1 item,/)).toBeOnTheScreen(); // not the family's
    expect(confirm()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    expect(confirm()).toBeDisabled();
    await press('checkbox', 'I understand this cannot be undone');
    await press('button', 'Delete account');
    expect(callFunction).toHaveBeenCalledWith('account-delete', 'POST', { confirm: 'DELETE' });
    expect(signOut).toHaveBeenCalled();
    expect(mockReset).toHaveBeenCalledWith(onlyWelcome);
  });

  it('keeps everything when the server did not take it', async () => {
    jest.mocked(callFunction).mockResolvedValue(null);
    await render(<DeleteAccountDialog onClose={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    await press('checkbox', 'I understand this cannot be undone');
    await press('button', 'Delete account');
    expect(screen.getByRole('alert')).toHaveTextContent(/Couldn't delete the account/);
    expect(signOut).not.toHaveBeenCalled();
  });
});
