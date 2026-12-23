import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import i18n from '@/lib/i18n';
import { handleReminderResponse } from '@/reminders/ReminderHost';
import { useSyncStatus } from '@/sync/runner';
import { useToast } from '@/ui';
import { UpdateCard } from '../UpdateCard';
import { UpdateHost } from '../UpdateHost';
import { useUpdate } from '../update';

jest.mock('@/db/client', () => ({ db: {} }));
jest.mock('@/sync/runner', () => {
  const { create } = jest.requireActual('zustand');
  return { useSyncStatus: create(() => ({ upgradeRequired: false })) };
});
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/lib/config', () => ({ config: { appVersion: '1.0.3' } }));
jest.mock('@/reminders/settings', () => ({ getReminderSettings: jest.fn() }));

const release = (latest: string, minSupported = '1.0.0') =>
  useUpdate.setState({
    checkedAt: Date.now(), // so it doesn't ask the server
    release: {
      latest,
      minSupported,
      notesEn: '- Faster scanning\n\n* Fixes',
      notesHi: 'तेज़ स्कैनिंग',
      storeUrl: 'https://store.example/sambhal',
    },
  });
const open = jest.spyOn(Linking, 'openURL');

beforeEach(async () => {
  jest.clearAllMocks();
  open.mockResolvedValue(undefined);
  useSyncStatus.setState({ upgradeRequired: false });
  useUpdate.setState({ release: null, checkedAt: Date.now() });
  useToast.setState({ toast: null });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('offers a newer version with what is new, and opens the store', async () => {
  release('1.1.0');
  await render(<UpdateCard />);
  expect(screen.getByText('Sambhal 1.1.0 · you have 1.0.3')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Update' }));
  expect(screen.getByText('• Faster scanning')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Update now' }));
  expect(open).toHaveBeenCalledWith('https://store.example/sambhal');
});

it('shows nothing when this is the newest', async () => {
  release('1.0.3');
  await render(
    <>
      <UpdateCard />
      <UpdateHost />
    </>,
  );
  expect(screen.queryByRole('button')).toBeNull();
});

it.each([
  ['the version is no longer supported', () => release('1.1.0', '1.0.4')],
  ['the server refused to sync', () => void useSyncStatus.setState({ upgradeRequired: true })],
])('covers the app when %s, and says if the store will not open', async (_, when) => {
  when();
  open.mockRejectedValue(new Error('no store'));
  await render(<UpdateHost />);
  expect(screen.getByText('Please update Sambhal')).toBeOnTheScreen();
  expect(screen.getByText(/This version \(1\.0\.3\)/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Update now' }));
  expect(useToast.getState().toast?.message).toMatch(/Couldn't open the store/);
});

it('opens the store from the notification, and Later does nothing', async () => {
  release('1.1.0');
  handleReminderResponse('later', { url: '/settings' }, null);
  expect(open).not.toHaveBeenCalled();
  await act(async () => handleReminderResponse('update', { url: '/settings' }, null));
  expect(open).toHaveBeenCalledWith('https://store.example/sambhal');
});
