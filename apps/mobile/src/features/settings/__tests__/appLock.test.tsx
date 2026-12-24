import { act, render, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { useGreeting } from '@/features/welcome/Greeting';
import { AppLockGate } from '../AppLockGate';
import { nothingToUnlockWith, unlock } from '../appLockNative';

jest.mock('../appLockNative', () => ({
  hideScreen: jest.fn(),
  nothingToUnlockWith: jest.fn(),
  unlock: jest.fn(),
}));
const mockUnlock = jest.mocked(unlock);

let send: (s: string) => void;
const go = (s: string) => act(async () => send(s));

beforeEach(() => {
  jest.clearAllMocks();
  mockUnlock.mockResolvedValue(false);
  jest.mocked(nothingToUnlockWith).mockResolvedValue(false);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, fn) => {
    send = fn as never;
    return { remove: jest.fn() } as never;
  });
  usePrefs.setState({ appLock: { enabled: true, after: 0, hideInRecents: true } });
  useSession.setState({ session: null, ready: false });
});

it('is locked from the first frame, before the saved session is read', async () => {
  await render(<AppLockGate />);
  expect(screen.getByRole('header')).toBeOnTheScreen();
  expect(mockUnlock).not.toHaveBeenCalled();
  await act(async () => useSession.setState({ session: { user: {} } as never, ready: true }));
  await waitFor(() => expect(mockUnlock).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('header')).toBeOnTheScreen();
});

it('asks only after the logo that is shown at start', async () => {
  useGreeting.setState({ since: 1, starting: true });
  useSession.setState({ session: { user: {} } as never, ready: true });
  await render(<AppLockGate />);
  await go('background');
  await go('active');
  expect(mockUnlock).not.toHaveBeenCalled();
  await act(async () => useGreeting.setState({ since: null, starting: false }));
  await waitFor(() => expect(mockUnlock).toHaveBeenCalledTimes(1));
});

it('gets out of the way when nobody is signed in', async () => {
  await render(<AppLockGate />);
  await act(async () => useSession.setState({ ready: true }));
  expect(screen.queryByRole('header')).toBeNull();
});

it("the phone's own prompt does not count as leaving, or it would ask for ever", async () => {
  let answer: (ok: boolean) => void = () => undefined;
  mockUnlock.mockImplementation(() => new Promise((r) => (answer = r)));
  useSession.setState({ session: { user: {} } as never, ready: true });
  await render(<AppLockGate />);
  await waitFor(() => expect(mockUnlock).toHaveBeenCalledTimes(1));
  await go('inactive');
  await go('background');
  await act(async () => answer(true));
  await go('active');
  expect(mockUnlock).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('header')).toBeNull();

  jest.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValue(5000);
  await go('background');
  await go('active');
  expect(mockUnlock).toHaveBeenCalledTimes(2);
  jest.mocked(Date.now).mockRestore();
});

it('does not shut people out when the phone has no screen lock any more', async () => {
  jest.mocked(nothingToUnlockWith).mockResolvedValue(true);
  useSession.setState({ session: { user: {} } as never, ready: true });
  await render(<AppLockGate />);
  await waitFor(() => expect(screen.queryByRole('header')).toBeNull());
});
