import { act, render, screen } from '@testing-library/react-native';
import { useSyncStatus } from '@/sync/status';
import { AT_LEAST_MS, AT_MOST_MS, GreetingHost, showGreeting } from '../Greeting';

const line = 'Every bill, warranty and renewal. Safely kept.';
const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  useSyncStatus.setState({ lastSyncedAt: null });
});
afterEach(() => jest.useRealTimers());

it('is not there when the app is only opened', async () => {
  await render(<GreetingHost />);
  expect(screen.queryByText(line)).toBeNull();
});

it('goes after two seconds once the account has come in', async () => {
  // From before: another account's
  useSyncStatus.setState({ lastSyncedAt: new Date(Date.now() - 60_000).toISOString() });
  await render(<GreetingHost />);
  await act(async () => showGreeting());
  expect(screen.getByText(line)).toBeOnTheScreen();
  await pass(500);
  await act(async () => useSyncStatus.setState({ lastSyncedAt: new Date().toISOString() }));
  await pass(AT_LEAST_MS - 600);
  expect(screen.getByText(line)).toBeOnTheScreen();
  await pass(200);
  expect(screen.queryByText(line)).toBeNull();
});

it('never waits longer than three seconds, also offline', async () => {
  await render(<GreetingHost />);
  await act(async () => showGreeting());
  await pass(AT_MOST_MS - 100);
  expect(screen.getByText(line)).toBeOnTheScreen();
  await pass(200);
  expect(screen.queryByText(line)).toBeNull();
});
