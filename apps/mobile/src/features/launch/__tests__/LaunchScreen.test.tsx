import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import i18n from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { LaunchScreen } from '../LaunchScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-reanimated', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  ...require('@/test/reanimatedStub'),
  useReducedMotion: jest.fn(() => false),
}));

const initial = usePrefs.getState();

async function inLanguage(language: 'en' | 'hi') {
  await act(async () => {
    await i18n.changeLanguage(language);
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  usePrefs.setState(initial, true);
  await inLanguage('en');
});

describe('Launch', () => {
  it('shows the brand, the Hindi motto and the English tagline', async () => {
    await render(<LaunchScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('Sambhal');
    expect(screen.getByText('सब संभाल के रखें।')).toBeOnTheScreen();
    expect(screen.getByText('Every bill, warranty and renewal - safely kept.')).toBeOnTheScreen();
    expect(screen.queryByText('संभाल')).toBeNull(); // the Hindi wordmark is for Hindi only
  });

  it('keeps the decorative objects away from screen readers', async () => {
    await render(<LaunchScreen />);
    expect(screen.queryByText('Covered')).toBeNull(); // hidden from the accessibility tree
    expect(screen.getAllByText('Covered', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getAllByText('Renews 16 Dec', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('Get started opens Welcome', async () => {
    await render(<LaunchScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
    expect(router.push).toHaveBeenCalledWith('/welcome');
    expect(usePrefs.getState().onboarded).toBe(false); // Welcome still comes next on restart
  });

  it('Log in skips Welcome from now on', async () => {
    await render(<LaunchScreen />);
    await fireEvent.press(screen.getByRole('link', { name: 'Log in' }));
    expect(router.push).toHaveBeenCalledWith('/log-in');
    expect(usePrefs.getState().onboarded).toBe(true);
  });

  it('is in Hindi', async () => {
    await inLanguage('hi');
    await render(<LaunchScreen />);
    expect(screen.getByText('संभाल')).toBeOnTheScreen();
    expect(screen.getByText('हर बिल, वारंटी और रिन्यूअल - सुरक्षित।')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'शुरू करें' })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'लॉग इन करें' })).toBeOnTheScreen();
    expect(screen.getAllByText('16 दिसं को रिन्यू', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('renders everything with Reduce Motion on', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await render(<LaunchScreen />);
    expect(screen.getByRole('button', { name: 'Get started' })).toBeOnTheScreen();
  });
});
