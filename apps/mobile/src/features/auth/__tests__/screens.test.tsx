import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { usePhoneSignIn } from '@/auth/phoneSignIn';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { useToast } from '@/ui/Toast';
import { EmailEntryScreen } from '../EmailEntryScreen';
import { SignInMethodsScreen } from '../SignInMethodsScreen';
import { RESEND_AFTER_S, VerifyScreen } from '../VerifyScreen';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    canDismiss: () => false,
    dismissAll: jest.fn(),
    dismissTo: jest.fn(),
  },
}));

const mockSignInWithOtp = jest.fn();
const mockVerifyOtp = jest.fn();
const mockUpdateUser = jest.fn();
const mockGetUser = jest.fn();
const mockRpc = jest.fn();
const mockTaken = jest.fn();
/** What the server has for the account; null: it didn't answer */
let mockProfile: { display_name: string; reminder_defaults: object } | null = null;
const mockInsert = jest.fn(async (_row: unknown) => ({ error: null }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithOtp: (a: unknown) => mockSignInWithOtp(a),
      verifyOtp: (a: unknown) => mockVerifyOtp(a),
      updateUser: (a: unknown) => mockUpdateUser(a),
      refreshSession: async () => ({ error: null }),
      getUser: () => mockGetUser(),
    },
    from: () => ({
      insert: mockInsert,
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mockProfile }) }) }),
    }),
    rpc: (name: string, args?: unknown) =>
      name === 'account_taken' ? mockTaken(args) : mockRpc(name),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = null;
  mockSignInWithOtp.mockResolvedValue({ error: null });
  mockTaken.mockResolvedValue({ data: 'no', error: null });
  mockVerifyOtp.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  mockRpc.mockResolvedValue({ error: null });
  // The server says whether it has SMS; known here, so nothing is fetched
  usePhoneSignIn.setState({ on: false });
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

  it('sends no code to an email that has an account, and offers to log in', async () => {
    mockTaken.mockResolvedValue({ data: 'yes', error: null });
    await render(<EmailEntryScreen mode="signUp" />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'Taken@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockTaken).toHaveBeenCalledWith({ address: 'taken@example.com' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This email already has an account. Log in instead.',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/log-in',
      params: { email: 'Taken@example.com' },
    });
    expect(mockSignInWithOtp).not.toHaveBeenCalled();
  });

  it.each([
    [{ data: 'wait', error: null }, /^Too many tries/],
    [{ data: null, error: { code: '', message: 'Failed to fetch' } }, /internet|connect/i],
  ])('sends none either when the server can’t say (%#)', async (answer, words) => {
    mockTaken.mockResolvedValue(answer);
    await render(<EmailEntryScreen mode="signUp" />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'amit.k@gmail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(screen.getByRole('alert')).toHaveTextContent(words);
    expect(mockSignInWithOtp).not.toHaveBeenCalled();
  });

  it('Log in never asks: it sends the code', async () => {
    await render(<EmailEntryScreen mode="logIn" initialEmail="amit.k@gmail.com" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockTaken).not.toHaveBeenCalled();
    expect(mockSignInWithOtp).toHaveBeenCalledTimes(1);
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
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="signUp" />,
    );
    expect(screen.getByText('We sent a 6-digit code to amit.k@gmail.com')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '48 21-36');
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: 'amit.k@gmail.com',
      token: '482136',
      type: 'email',
    });
    expect(router.replace).toHaveBeenCalledWith('/onboarding/name');
    expect(usePrefs.getState().setupDone).toBe(false);
    // Proof of the notice they agreed to
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'u1', purpose: 'account', granted: true }),
    );
  });

  it('after Log in, opens Home and takes display choices from the account', async () => {
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="logIn" />,
    );
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '482136');
    expect(router.replace).toHaveBeenCalledWith('/home');
    expect(usePrefs.getState()).toMatchObject({ setupDone: true, profileSync: 'pull' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('an account that was set up goes to Home, whichever button was used', async () => {
    mockProfile = { display_name: 'Aryan Garg', reminder_defaults: { owned_types: [] } };
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="signUp" />,
    );
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '482136');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/home'));
    expect(usePrefs.getState()).toMatchObject({ setupDone: true, profileSync: 'pull' });
  });

  it('an account left half-way through is set up after Log in', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'amit.k@gmail.com' } } });
    mockProfile = { display_name: 'amit.k', reminder_defaults: {} };
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="logIn" />,
    );
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '482136');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/onboarding/name'));
  });

  it('an older account with a name of its own is not asked again', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'amit.k@gmail.com' } } });
    mockProfile = { display_name: 'Amit Kumar', reminder_defaults: {} };
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="signUp" />,
    );
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '482136');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/home'));
  });

  it('says when a code is wrong and clears it', async () => {
    mockVerifyOtp.mockResolvedValue({ error: { code: 'otp_expired', status: 403 } });
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="logIn" />,
    );
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '000000');
    expect(screen.getByRole('alert')).toHaveTextContent(
      "That code didn't work. Check it, or ask for a new one.",
    );
    expect(screen.getByLabelText('6-digit verification code')).toHaveDisplayValue('');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('lets the user ask for a new code after the countdown', async () => {
    jest.useFakeTimers();
    mockSignInWithOtp.mockResolvedValue({ error: null });
    await render(
      <VerifyScreen target={{ kind: 'email', value: 'amit.k@gmail.com' }} mode="logIn" />,
    );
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

describe('Phone sign-in', () => {
  beforeEach(() => usePhoneSignIn.setState({ on: true }));

  it('shows only email until the server has SMS', async () => {
    usePhoneSignIn.setState({ on: false });
    await render(<EmailEntryScreen mode="signUp" />);
    expect(screen.queryByRole('radio', { name: 'WhatsApp' })).toBeNull();
    expect(screen.getByLabelText('Email')).toBeOnTheScreen();
  });

  it('sends an SMS code to a +91 number, as typed or pasted', async () => {
    await render(<EmailEntryScreen mode="signUp" />);
    await fireEvent.press(screen.getByRole('radio', { name: 'WhatsApp' }));
    expect(
      screen.getByText("We'll send a 6-digit code on WhatsApp to this number."),
    ).toBeOnTheScreen();
    expect(screen.getByText('+91')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '098765 43210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockSignInWithOtp).toHaveBeenCalledWith({
      phone: '+919876543210',
      options: { shouldCreateUser: true, data: { language: 'en' } },
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/verify',
      params: { phone: '098765 43210', mode: 'signUp' },
    });
  });

  it('explains a number that is not an Indian mobile, without calling the server', async () => {
    await render(<EmailEntryScreen mode="logIn" initialMethod="phone" />);
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '12345 67890');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please enter a 10-digit Indian mobile number.',
    );
    expect(mockSignInWithOtp).not.toHaveBeenCalled();
  });

  it('on Log in with an unknown number, offers to create an account with it', async () => {
    mockSignInWithOtp.mockResolvedValue({ error: { code: 'otp_disabled', status: 422 } });
    await render(<EmailEntryScreen mode="logIn" initialMethod="phone" />);
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '9876543210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(
      screen.getByText("There's no account with this number yet. Create one instead."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/sign-up',
      params: { method: 'phone', phone: '9876543210' },
    });
  });

  it('checks the SMS code, then sets up the new account', async () => {
    await render(<VerifyScreen target={{ kind: 'phone', value: '9876543210' }} mode="signUp" />);
    expect(screen.getByText('Sent to +91 98765 43210')).toBeOnTheScreen();
    expect(screen.getByText('Send again in 1:00')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '471209');
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      phone: '+919876543210',
      token: '471209',
      type: 'sms',
    });
    expect(router.replace).toHaveBeenCalledWith('/onboarding/name');
  });

  it('goes back to email from the code screen', async () => {
    await render(<VerifyScreen target={{ kind: 'phone', value: '9876543210' }} mode="logIn" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Use email instead' }));
    expect(router.dismissTo).toHaveBeenCalledWith({
      pathname: '/log-in',
      params: { method: 'email' },
    });
  });
});

describe('Ways to sign in', () => {
  const signedIn = (user: { email?: string; phone?: string }) =>
    useSession.setState({
      ready: true,
      session: { user: { id: 'u1', ...user } } as never,
    });

  it('shows the email with a tick, and lets a phone be added when the server has SMS', async () => {
    usePhoneSignIn.setState({ on: true });
    signedIn({ email: 'amit.k@gmail.com', phone: '' });
    await render(<SignInMethodsScreen />);
    expect(screen.getByRole('header')).toHaveTextContent('Ways to sign in');
    expect(screen.getByLabelText('Email, amit.k@gmail.com')).toBeOnTheScreen();
    expect(screen.getByLabelText('Phone, Not added')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'If you lose your phone number, whoever gets it next could receive your codes. Keep your email up to date.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add: Phone' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/add-sign-in',
      params: { kind: 'phone' },
    });
  });

  it('an account made with a phone can add an email', async () => {
    signedIn({ phone: '919876543210' });
    await render(<SignInMethodsScreen />);
    expect(screen.getByLabelText('Phone, +91 98765 43210')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add: Email' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/add-sign-in',
      params: { kind: 'email' },
    });
  });

  it('adds an email: code to the new address, then back to the list', async () => {
    await render(<EmailEntryScreen mode="add" initialMethod="email" />);
    expect(screen.getByRole('header')).toHaveTextContent('Add your email');
    expect(screen.queryByRole('radio', { name: 'WhatsApp' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'Amit.K@gmail.com ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockUpdateUser).toHaveBeenCalledWith({ email: 'amit.k@gmail.com' });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/verify-sign-in',
      params: { email: 'Amit.K@gmail.com' },
    });

    await render(<VerifyScreen target={{ kind: 'email', value: 'Amit.K@gmail.com' }} mode="add" />);
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '718143');
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: 'amit.k@gmail.com',
      token: '718143',
      type: 'email_change',
    });
    expect(useToast.getState().toast?.message).toBe('Email added. You can sign in with it now.');
    expect(router.dismissTo).toHaveBeenCalledWith('/settings/sign-in');
  });

  it('says when a phone is already used by another account', async () => {
    mockUpdateUser.mockResolvedValue({ error: { code: 'phone_exists', status: 422 } });
    await render(<EmailEntryScreen mode="add" initialMethod="phone" />);
    await fireEvent.changeText(screen.getByLabelText('Mobile number'), '98765 43210');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockUpdateUser).toHaveBeenCalledWith({ phone: '+919876543210' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This number is already used by another Sambhal account.',
    );
  });
});

describe('Changing and removing a way to sign in', () => {
  const signedIn = (user: { email?: string; phone?: string }) =>
    useSession.setState({ ready: true, session: { user: { id: 'u1', ...user } } as never });

  it('offers Change for both, and Remove for the phone while there is an email', async () => {
    usePhoneSignIn.setState({ on: true });
    signedIn({ email: 'amit.k@gmail.com', phone: '919876543210' });
    await render(<SignInMethodsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Change: Email' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/add-sign-in',
      params: { kind: 'email', from: 'amit.k@gmail.com' },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Change: Phone' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/add-sign-in',
      params: { kind: 'phone', from: '919876543210' },
    });
    expect(screen.queryByRole('button', { name: 'Remove: Email' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Remove: Phone' }));
    expect(screen.getByText('Remove your phone number?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(mockRpc).toHaveBeenCalledWith('remove_sign_in_phone');
    expect(useToast.getState().toast?.message).toBe('Phone number removed.');
  });

  it('a phone that is the only way in cannot be removed', async () => {
    usePhoneSignIn.setState({ on: true });
    signedIn({ phone: '919876543210' });
    await render(<SignInMethodsScreen />);
    expect(screen.queryByRole('button', { name: 'Remove: Phone' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Change: Phone' })).toBeOnTheScreen();
  });

  it('says so when the number could not be removed', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'offline' } });
    signedIn({ email: 'amit.k@gmail.com', phone: '919876543210' });
    await render(<SignInMethodsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Remove: Phone' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(
      screen.getByText("Couldn't remove it. Check your internet and try again."),
    ).toBeOnTheScreen();
  });

  it('a new email needs the code from the current address too', async () => {
    await render(
      <EmailEntryScreen mode="add" initialMethod="email" changeFrom="amit.k@gmail.com" />,
    );
    expect(screen.getByRole('header')).toHaveTextContent('Change your email');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'amit.garg@gmail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/verify-sign-in',
      params: { email: 'amit.garg@gmail.com', from: 'amit.k@gmail.com' },
    });

    // The new address's code: the account still has the old one, so on to its code
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'amit.k@gmail.com' } } });
    await render(
      <VerifyScreen
        target={{ kind: 'email', value: 'amit.garg@gmail.com' }}
        mode="add"
        changeFrom="amit.k@gmail.com"
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '745971');
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/settings/verify-sign-in',
      params: { email: 'amit.k@gmail.com', confirmFor: 'amit.garg@gmail.com' },
    });
    expect(router.dismissTo).not.toHaveBeenCalled();

    // The current address's code finishes it
    await render(
      <VerifyScreen
        target={{ kind: 'email', value: 'amit.k@gmail.com' }}
        mode="add"
        confirmFor="amit.garg@gmail.com"
      />,
    );
    expect(
      screen.getByText(
        'We also sent a code to your current email, amit.k@gmail.com. Enter it to finish the change.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('6-digit verification code'), '174479');
    expect(mockVerifyOtp).toHaveBeenLastCalledWith({
      email: 'amit.k@gmail.com',
      token: '174479',
      type: 'email_change',
    });
    expect(useToast.getState().toast?.message).toBe(
      'Email changed. Sign in with the new one from now on.',
    );
    expect(router.dismissTo).toHaveBeenCalledWith('/settings/sign-in');
  });
});
