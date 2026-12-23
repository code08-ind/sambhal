// The tab bar inside Expo Router's real tab navigator: tapping a tab must change the screen.
// (A hand-made `navigation` prop hid a crash here after the move to SDK 58.)
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { Text } from '@/ui';
import TabsLayout from '../../../../app/(tabs)/_layout';

// Expo Router's testing library brings its own, which has less than the app uses
jest.mock('react-native-reanimated', () => jest.requireActual('@/test/reanimatedStub'));
jest.mock('@/features/backup/BackupHost', () => ({ BackupHost: () => null }));
jest.mock('@/sync/runner', () => ({ useSyncRunner: jest.fn() }));
jest.mock('@/features/capture/actions', () => ({ useAddSheet: { getState: jest.fn() } }));

const page = (name: string) =>
  function Page() {
    return <Text>{`${name} page`}</Text>;
  };

async function open() {
  useSession.setState({ session: { user: { id: 'u' } } as never, ready: true });
  await act(async () => {
    await renderRouter(
      {
        '(tabs)/_layout': TabsLayout,
        '(tabs)/home': page('Home'),
        '(tabs)/items': page('Items'),
        '(tabs)/calendar': page('Calendar'),
        '(tabs)/family': page('Family'),
        '(tabs)/help': page('Help'),
      },
      { initialUrl: '/home' },
    );
  });
}

afterEach(() => act(() => usePrefs.setState({ uiMode: 'standard' })));

it('each tab opens its screen', async () => {
  await open();
  expect(screen).toHavePathname('/home');
  for (const [tab, path] of [
    ['Items', '/items'],
    ['Calendar', '/calendar'],
    ['Family', '/family'],
    ['Home', '/home'],
  ] as const) {
    await fireEvent.press(screen.getByRole('tab', { name: tab }));
    expect(screen).toHavePathname(path);
  }
});

it('Simple Mode has its own three', async () => {
  await act(async () => usePrefs.setState({ uiMode: 'simple' }));
  await open();
  await fireEvent.press(screen.getByRole('tab', { name: 'My things' }));
  expect(screen).toHavePathname('/items');
  await fireEvent.press(screen.getByRole('tab', { name: 'Help' }));
  expect(screen).toHavePathname('/help');
});
