import { authErrorKey, isValidEmail, requestCode, verifyCode } from '@/auth/emailCode';

const fakeClient = (error: unknown = null) => {
  const calls: unknown[] = [];
  const client = {
    auth: {
      signInWithOtp: async (args: unknown) => (calls.push(['otp', args]), { error }),
      verifyOtp: async (args: unknown) => (calls.push(['verify', args]), { error }),
    },
  };
  return { client: client as never, calls };
};

describe('email code sign-in', () => {
  it('checks the email before calling the server', async () => {
    expect(isValidEmail(' amit.k@gmail.com ')).toBe(true);
    expect(isValidEmail('amit@gmail')).toBe(false);
    const { client, calls } = fakeClient();
    expect(await requestCode(client, 'not-an-email', { createUser: true, language: 'en' })).toEqual(
      { ok: false, error: 'errorEmail' },
    );
    expect(calls).toHaveLength(0);
  });

  it('sends a trimmed, lower-case email, and only creates accounts from Create account', async () => {
    const { client, calls } = fakeClient();
    await requestCode(client, '  Amit.K@Gmail.com ', { createUser: false, language: 'hi' });
    expect(calls[0]).toEqual([
      'otp',
      { email: 'amit.k@gmail.com', options: { shouldCreateUser: false, data: { language: 'hi' } } },
    ]);
  });

  it('only sends six-digit codes', async () => {
    const { client, calls } = fakeClient();
    expect(await verifyCode(client, 'a@b.co', '12345')).toEqual({ ok: false, error: 'errorCode' });
    expect(calls).toHaveLength(0);
    expect(await verifyCode(client, 'a@b.co', '123456')).toEqual({ ok: true });
    expect(calls[0]).toEqual(['verify', { email: 'a@b.co', token: '123456', type: 'email' }]);
  });

  it('turns server errors into messages the screens can show', () => {
    expect(authErrorKey({ code: 'otp_expired', status: 403 })).toBe('errorCode');
    expect(authErrorKey({ code: 'otp_disabled', status: 422 })).toBe('errorNoAccount');
    expect(authErrorKey({ code: 'over_email_send_rate_limit', status: 429 })).toBe('errorTooMany');
    expect(authErrorKey({ name: 'AuthRetryableFetchError', status: 0 })).toBe('errorNetwork');
    expect(authErrorKey({ code: 'email_address_invalid' })).toBe('errorEmail');
  });
});

it('says when the account is being erased, not that the internet is off', () => {
  expect(authErrorKey({ code: 'user_banned', status: 403 })).toBe('errorErased');
});

describe('Google Play’s reviewers', () => {
  const email = ' Play-Review@roznio.com ';
  const real = global.fetch;
  afterEach(() => void (global.fetch = real));
  const server = (status: number, body: unknown = {}) => {
    const f = jest.fn(async () => ({ ok: status === 200, status, json: async () => body }));
    global.fetch = f as never;
    return f;
  };

  it('are sent no code, and shown no robot check', async () => {
    const { client, calls } = fakeClient();
    const captcha = jest.fn();
    for (const createUser of [true, false])
      expect(await requestCode(client, email, { createUser, language: 'en', captcha })).toEqual({
        ok: true,
      });
    expect(calls).toHaveLength(0);
    expect(captcha).not.toHaveBeenCalled();
  });

  it('get in with the token our server gives for their code', async () => {
    const { client, calls } = fakeClient();
    const f = server(200, { token_hash: 'once' });
    expect(await verifyCode(client, email, '123456')).toEqual({ ok: true });
    expect(f).toHaveBeenCalledWith(
      expect.stringMatching(/\/review-sign-in$/),
      expect.objectContaining({ body: '{"code":"123456"}' }),
    );
    expect(calls).toEqual([['verify', { token_hash: 'once', type: 'email' }]]);
  });

  it.each([
    [403, 'errorCode'],
    [404, 'errorCode'],
    [429, 'errorTooMany'],
    [500, 'errorNetwork'],
  ])('a %s from it says %s', async (status, error) => {
    const { client, calls } = fakeClient();
    server(status);
    expect(await verifyCode(client, email, '123456')).toEqual({ ok: false, error });
    expect(calls).toHaveLength(0);
  });

  it('nobody else goes that way', async () => {
    const { client } = fakeClient();
    const f = server(200, { token_hash: 'once' });
    await verifyCode(client, 'play-review@roznio.com.example.com', '123456');
    expect(f).not.toHaveBeenCalled();
  });
});
