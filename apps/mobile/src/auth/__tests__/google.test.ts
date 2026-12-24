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
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex', BASE64: 'base64' },
  getRandomBytes: (n: number) => new Uint8Array(n).fill(7),
  digestStringAsync: async (_a: string, text: string, o: { encoding: 'hex' | 'base64' }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use import
    require('node:crypto').createHash('sha256').update(text).digest(o.encoding),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const open = jest.mocked(openAuthSessionAsync);
const user = { created_at: '2026-12-01T10:00:00Z', last_sign_in_at: '2026-12-23T10:00:00Z' };
const tokens = { access_token: 'a', refresh_token: 'r' };
const signedIn = { data: { session: { ...tokens, user } }, error: null };
// The function google-sign-in: not set up, unless a test says so
const server = jest.fn(async (_url: string, _init?: RequestInit) =>
  Response.json({ client_id: null }),
);
const app = {
  auth: {
    setSession: jest.fn(async () => ({ data: { session: { ...tokens, user } }, error: null })),
    getSession: jest.fn(async () => ({ data: { session: tokens } })),
    signInWithIdToken: jest.fn(async (_: { nonce: string }) => signedIn),
    linkIdentity: jest.fn(async (_: { nonce: string }) => signedIn),
  },
};
const client = app as never;
const back = (url: string) => open.mockResolvedValueOnce({ type: 'success', url });

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = server as never;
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

describe('through our own address', () => {
  const start = { client_id: 'id.apps.example', redirect_uri: 'https://sambhal.example/google' };
  const answer = (token: Response) =>
    server.mockImplementation(async (_url, init) =>
      init?.method === 'POST' ? token : Response.json(start),
    );
  afterEach(() => server.mockImplementation(async () => Response.json({ client_id: null })));
  const state = `app.${'07'.repeat(32)}`;
  const asked = () => new URL(open.mock.calls.at(-1)![0]).searchParams;

  it('signs in with the token its code was changed for', async () => {
    answer(Response.json({ id_token: 'token' }));
    back(`sambhal://google?code=4%2Fa&state=${state}`);
    expect(await signInWithGoogle(client)).toMatchObject({ ok: true, isNew: false });
    expect(asked().get('redirect_uri')).toBe(start.redirect_uri);
    expect(asked().get('state')).toBe(state);
    expect(asked().get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const sent = JSON.parse(String(server.mock.calls.at(-1)![1]!.body)) as { code: string };
    expect(sent).toEqual({ code: '4/a', verifier: '07'.repeat(32) });
    // Google gets the nonce's hash, the auth server the nonce
    const { nonce } = app.auth.signInWithIdToken.mock.calls[0]![0];
    expect(asked().get('nonce')).toMatch(/^[0-9a-f]{64}$/);
    expect(asked().get('nonce')).not.toBe(nonce);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('links, and says when another account has it', async () => {
    answer(Response.json({ id_token: 'token' }));
    back(`sambhal://google?code=c&state=${state}`);
    app.auth.linkIdentity.mockResolvedValueOnce({
      data: { session: null },
      error: { code: 'identity_already_exists' },
    } as never);
    expect(await linkGoogle(client)).toEqual({ ok: false, error: 'errorGoogleTaken' });
    expect(app.auth.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('refuses an answer it did not ask for, and a code Google refuses', async () => {
    answer(Response.json({}, { status: 403 }));
    back('sambhal://google?code=c&state=app.other');
    expect(await signInWithGoogle(client)).toEqual({ ok: false, error: 'errorGoogle' });
    expect(server).toHaveBeenCalledTimes(1);
    back(`sambhal://google?code=c&state=${state}`);
    expect(await signInWithGoogle(client)).toEqual({ ok: false, error: 'errorGoogle' });
    back(`sambhal://google?error=access_denied&state=${state}`);
    expect(await signInWithGoogle(client)).toEqual({ ok: false, error: null });
  });
});
