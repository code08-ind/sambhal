// Signing out from Settings: the login ends first, and the rest takes a moment on a phone. Settings has a
// signed-out form (language, mode, theme), which must not be seen on the way to Welcome.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import { signOut } from '@/auth/signOut';
import type { Db } from '@/db/types';
import { callFunction } from '@/lib/functions';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { SettingsScreen } from '../SettingsScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
const mockReset = jest.fn();
jest.mock('expo-router', () => ({
  useNavigation: () => ({
    getState: () => ({ routeNames: ['welcome', 'settings'] }),
    getParent: () => undefined,
    reset: mockReset,
  }),
  router: { back: jest.fn(), canGoBack: () => true, push: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn(async () => null) }));
jest.mock('@/auth/signOut', () => ({ signOut: jest.fn() }));

let finish: () => void;
let fail: (e: Error) => void;

beforeEach(async () => {
  mockReset.mockClear();
  mockDb = memoryDb();
  // As the real one: the login is gone at once, the server and the phone's data come after
  jest.mocked(signOut).mockImplementation(() => {
    useSession.setState({ session: null });
    return new Promise<void>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
  });
  useSession.setState({
    session: {
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'asha@example.com' },
    } as never,
    ready: true,
  });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

const button = (name: string | RegExp) =>
  screen.getAllByRole('button', { name, includeHiddenElements: true }).at(-1)!;

async function leave() {
  await render(<SettingsScreen />);
  await fireEvent.press(button(/^Sign out/));
  await fireEvent.press(button(/^Sign out/));
  expect(useSession.getState().session).toBeNull();
}

/** Still the signed-in Settings, with the sheet over it */
function expectNoSignedOutForm() {
  expect(screen.getByText(i18n.t('auth.signOutTitle'))).toBeOnTheScreen();
  expect(screen.getByText('asha@example.com', { includeHiddenElements: true })).toBeOnTheScreen();
}

it('keeps the sheet up until the phone is cleared, then goes to Welcome', async () => {
  await leave();
  expectNoSignedOutForm();
  // Too late to change one's mind
  await fireEvent.press(button('Cancel'));
  await fireEvent.press(button('Close'));
  expectNoSignedOutForm();
  expect(mockReset).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(mockReset).toHaveBeenCalledTimes(1);
});

it('goes to Welcome even when clearing the phone fails', async () => {
  await leave();
  await act(async () => fail(new Error('disk')));
  expect(mockReset).toHaveBeenCalledTimes(1);
});

it('deleting the account keeps its dialog up in the same way', async () => {
  jest.mocked(callFunction).mockResolvedValue({ ok: true } as never);
  await render(<SettingsScreen />);
  await fireEvent.press(button('Delete account'));
  await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await fireEvent.press(
    screen.getByRole('checkbox', { name: 'I understand this cannot be undone' }),
  );
  await fireEvent.press(button('Delete account'));
  expect(useSession.getState().session).toBeNull();
  await fireEvent.press(button('Cancel'));
  expect(screen.getByLabelText('Type DELETE to confirm')).toBeOnTheScreen();
  expect(screen.getByText('asha@example.com', { includeHiddenElements: true })).toBeOnTheScreen();
  await act(async () => finish());
  expect(mockReset).toHaveBeenCalledTimes(1);
});
