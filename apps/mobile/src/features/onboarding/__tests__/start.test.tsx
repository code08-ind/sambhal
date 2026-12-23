import { render, screen } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import Start from '../../../../app/index';

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
  const { Text } = require('react-native');
  return { Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text> };
});
jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));

const signedIn = { session: { user: { id: 'u1' } } as never, ready: true };

describe('Start', () => {
  it('opens Welcome on a new install', async () => {
    useSession.setState({ session: null, ready: true });
    usePrefs.setState({ onboarded: false });
    await render(<Start />);
    expect(screen.getByText('to /welcome')).toBeOnTheScreen();
  });

  it('opens Welcome when signed out after the first visit', async () => {
    useSession.setState({ session: null, ready: true });
    usePrefs.setState({ onboarded: true });
    await render(<Start />);
    expect(screen.getByText('to /welcome')).toBeOnTheScreen();
  });

  it('resumes onboarding for a new account that left it half-way', async () => {
    useSession.setState(signedIn);
    usePrefs.setState({ setupDone: false });
    await render(<Start />);
    expect(screen.getByText('to /onboarding/name')).toBeOnTheScreen();
  });

  it('opens Home once set up', async () => {
    useSession.setState(signedIn);
    usePrefs.setState({ setupDone: true });
    await render(<Start />);
    expect(screen.getByText('to /home')).toBeOnTheScreen();
  });
});
