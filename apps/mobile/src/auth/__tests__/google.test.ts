import { openAuthSessionAsync } from 'expo-web-browser';
import { redirectSystemPath } from '../../../app/+native-intent';
import { googleOf, justMade, linkGoogle, signInWithGoogle } from '../google';

const mockTrip = {
  signInWithOAuth: jest.fn(),
  linkIdentity: jest.fn(),
  exchangeCodeForSession: jest.fn(),
  setSession: jest.fn(),
};
const mockCreate = jest.fn((..._: unknown[]) => ({ auth: mockTrip }));
jest.mock('@supabase/supabase-js', () => ({ createClient: (...a: unknown[]) => mockCreate(...a) }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const open = jest.mocked(openAuthSessionAsync);
const user = { created_at: '2026-12-01T10:00:00Z', last_sign_in_at: '2026-12-23T10:00:00Z' };
const tokens = { access_token: 'a', refresh_token: 'r' };
const app = {
  auth: {
    setSession: jest.fn(async () => ({ data: { session: { ...tokens, user } }, error: null })),
    getSession: jest.fn(async () => ({ data: { session: tokens } })),
  },
};
const client = app as never;
const back = (url: string) => open.mockResolvedValueOnce({ type: 'success', url });

beforeEach(() => {
  jest.clearAllMocks();
  const go = async () => ({ data: { url: 'https://auth.example/go' }, error: null });
  mockTrip.signInWithOAuth.mockImplementation(go);
  mockTrip.linkIdentity.mockImplementation(go);
  mockTrip.setSession.mockResolvedValue({ error: null });
  mockTrip.exchangeCodeForSession.mockResolvedValue({ data: { session: tokens }, error: null });
});

it('goes to Google and back, and gives the session to the app', async () => {
  back('sambhal://google?code=abc');
  expect(await signInWithGoogle(client)).toMatchObject({ ok: true, isNew: false });
  expect(mockCreate.mock.calls[0]![2]).toMatchObject({ auth: { flowType: 'pkce' } });
  expect(open).toHaveBeenCalledWith('https://auth.example/go', 'sambhal://google');
  expect(mockTrip.exchangeCodeForSession).toHaveBeenCalledWith('abc');
  expect(app.auth.setSession).toHaveBeenCalledWith(tokens);
});

it('says nothing when they closed the page or cancelled', async () => {
  open.mockResolvedValueOnce({ type: 'dismiss' } as never);
  expect(await signInWithGoogle(client)).toEqual({ ok: false, error: null });
  back('sambhal://google?error=access_denied&error_description=no');
  expect(await signInWithGoogle(client)).toEqual({ ok: false, error: null });
  expect(app.auth.setSession).not.toHaveBeenCalled();
});

it('says why it failed', async () => {
  back('sambhal://google?error=access_denied&error_code=user_banned#x');
  expect(await signInWithGoogle(client)).toEqual({ ok: false, error: 'errorErased' });
  back('sambhal://google?code=old');
  mockTrip.exchangeCodeForSession.mockResolvedValueOnce({
    data: {},
    error: { code: 'flow_state_expired', status: 422 },
  });
  expect(await signInWithGoogle(client)).toEqual({ ok: false, error: 'errorGoogle' });
});

it('links a Google account to the one signed in, unless another account has it', async () => {
  back('sambhal://google?code=abc');
  expect(await linkGoogle(client)).toMatchObject({ ok: true });
  expect(mockTrip.setSession).toHaveBeenCalledWith(tokens);
  back('sambhal://google?error=server_error&error_code=identity_already_exists');
  expect(await linkGoogle(client)).toEqual({ ok: false, error: 'errorGoogleTaken' });
});

it('knows a new account, and which Google account can be removed', () => {
  expect(justMade({ user } as never)).toBe(false);
  expect(justMade({ user: { ...user, last_sign_in_at: '2026-12-01T10:00:01Z' } } as never)).toBe(
    true,
  );
  const google = { provider: 'google', identity_data: { email: 'amit@gmail.com' } };
  expect(googleOf({ email: 'a@b.in', identities: [] } as never)).toBeNull();
  expect(googleOf({ email: 'a@b.in', identities: [google] } as never)).toMatchObject({
    email: 'amit@gmail.com',
    removable: false,
  });
  expect(
    googleOf({ email: 'a@b.in', identities: [google, { provider: 'email' }] } as never),
  ).toMatchObject({ removable: true });
});

it('the way back is not a screen; other links are', () => {
  expect(redirectSystemPath({ path: 'sambhal://google?code=abc', initial: false })).toBeNull();
  expect(redirectSystemPath({ path: 'sambhal://j/ABC', initial: true })).toBe('sambhal://j/ABC');
});
