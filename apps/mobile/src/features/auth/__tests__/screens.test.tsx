import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { usePrefs } from '@/prefs/store';
import { EmailEntryScreen } from '../EmailEntryScreen';
import { RESEND_AFTER_S, VerifyScreen } from '../VerifyScreen';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    canDismiss: () => false,
    dismissAll: jest.fn(),
  },
}));

const mockSignInWithOtp = jest.fn();
const mockVerifyOtp = jest.fn();
const mockInsert = jest.fn(async (_row: unknown) => ({ error: null }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithOtp: (a: unknown) => mockSignInWithOtp(a),
      verifyOtp: (a: unknown) => mockVerifyOtp(a),
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
    },
    from: () => ({ insert: mockInsert }),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSignInWithOtp.mockResolvedValue({ error: null });
  mockVerifyOtp.mockResolvedValue({ error: null });
});

describe('Create account / Log in', () => {
  it('sends a code and moves on to the code screen', async () => {
    await render(<EmailEntryScreen mode="signUp" />);
    expect(screen.getByRole('header')).toHaveTextContent('Create your account');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'amit.k@gmail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockSignInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'amit.k@gmail.com' }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/verify',
      params: { email: 'amit.k@gmail.com', mode: 'signUp' },
    });
  });

  it('explains a bad email next to the field without calling the server', async () => {
    await render(<EmailEntryScreen mode="signUp" />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'amit@gmail');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address.');
    expect(mockSignInWithOtp).not.toHaveBeenCalled();
  });

  it('on Log in with an unknown email, offers to create an account', async () => {
    mockSignInWithOtp.mockResolvedValue({ error: { code: 'otp_disabled', status: 422 } });
    await render(<EmailEntryScreen mode="logIn" />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'new@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(
      screen.getByText("There's no account with this email yet. Create one instead."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/sign-up',
      params: { email: 'new@example.com' },
    });
  });
});

describe('Enter the code', () => {
  it('verifies as soon as six digits are in, then sets up the new account', async () => {
    await render(<VerifyScreen email="amit.k@gmail.com" mode="signUp" />);
    expect(screen.getByText('We sent a 6-digit code to amit.k@gmail.com')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '48 21-36');
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: 'amit.k@gmail.com',
      token: '482136',
      type: 'email',
    });
    expect(router.replace).toHaveBeenCalledWith('/onboarding/mode');
    expect(usePrefs.getState().setupDone).toBe(false);
    // Proof of the notice they agreed to
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'u1', purpose: 'account', granted: true }),
    );
  });

  it('after Log in, opens Home and takes display choices from the account', async () => {
    await render(<VerifyScreen email="amit.k@gmail.com" mode="logIn" />);
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '482136');
    expect(router.replace).toHaveBeenCalledWith('/home');
    expect(usePrefs.getState()).toMatchObject({ setupDone: true, profileSync: 'pull' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('says when a code is wrong and clears it', async () => {
    mockVerifyOtp.mockResolvedValue({ error: { code: 'otp_expired', status: 403 } });
    await render(<VerifyScreen email="amit.k@gmail.com" mode="logIn" />);
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '000000');
    expect(screen.getByRole('alert')).toHaveTextContent(
      "That code didn't work. Check it, or ask for a new one.",
    );
    expect(screen.getByLabelText('6-digit verification code')).toHaveDisplayValue('');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('lets the user ask for a new code after the countdown', async () => {
    jest.useFakeTimers();
    await render(<VerifyScreen email="amit.k@gmail.com" mode="logIn" />);
    expect(screen.getByText('Resend code in 1:00')).toBeOnTheScreen();
    for (let i = 0; i < RESEND_AFTER_S; i++) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Resend code' }));
    expect(mockSignInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'amit.k@gmail.com',
        options: expect.objectContaining({ shouldCreateUser: false }),
      }),
    );
    expect(screen.getByText('We sent a new code.')).toBeOnTheScreen();
    jest.useRealTimers();
  });
});
