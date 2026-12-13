import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { DisplaySettings } from '../DisplaySettings';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));
// Signed out: no sign-out section, and nothing touches the native database
jest.mock('@/auth/session', () => ({
  useSession: (pick: (s: { session: null }) => unknown) => pick({ session: null }),
}));
jest.mock('../SignOutSection', () => ({ SignOutSection: () => null }));

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
  await act(async () => {
    usePrefs.setState({ theme: 'system', uiMode: 'standard', language: null });
  });
});

describe('Display settings', () => {
  it('switches the whole screen to Hindi at once and remembers it', async () => {
    await render(<DisplaySettings />);
    await fireEvent.press(screen.getByRole('radio', { name: 'हिंदी' }));
    expect(screen.getByRole('header')).toHaveTextContent('सेटिंग्स');
    expect(screen.getByRole('radio', { name: 'हाई कॉन्ट्रास्ट' })).toBeOnTheScreen();
    expect(usePrefs.getState().language).toBe('hi');
  });

  it('changes theme and mode independently of language', async () => {
    await render(<DisplaySettings />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Simple' }));
    expect(usePrefs.getState()).toMatchObject({ theme: 'dark', uiMode: 'simple' });
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
  });
});
