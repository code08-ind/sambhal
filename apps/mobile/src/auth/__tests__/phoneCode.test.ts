import { formatPhone, mobileDigits } from '../phoneCode';
import { checkPhoneSignIn, usePhoneSignIn } from '../phoneSignIn';

jest.mock('@/lib/config', () => ({
  config: { supabaseUrl: 'http://auth.test', supabaseKey: 'key' },
}));

describe('mobile numbers', () => {
  it.each([
    ['9876543210', '9876543210'],
    ['98765 43210', '9876543210'],
    ['+91 98765-43210', '9876543210'],
    ['+919876543210', '9876543210'],
    ['919876543210', '9876543210'],
    ['09876543210', '9876543210'],
    ['(987) 654 3210', '9876543210'],
    ['6000000000', '6000000000'],
  ])('takes %s', (typed, digits) => expect(mobileDigits(typed)).toBe(digits));

  it.each(['5876543210', '987654321', '98765432101', '+14155552671', '+449876543210', 'abc', ''])(
    'refuses %s',
    (typed) => expect(mobileDigits(typed)).toBeNull(),
  );

  it('shows the server number the way people read it', () => {
    expect(formatPhone('919876543210')).toBe('+91 98765 43210');
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210');
    expect(formatPhone('14155552671')).toBe('14155552671');
  });
});

describe('whether phone sign-in is on', () => {
  beforeEach(() => usePhoneSignIn.setState({ on: null }));

  it('asks the auth server once', async () => {
    const fetcher = jest.fn(async () => ({
      ok: true,
      json: async () => ({ external: { email: true, phone: true } }),
    }));
    await checkPhoneSignIn(fetcher as never);
    await checkPhoneSignIn(fetcher as never);
    expect(usePhoneSignIn.getState().on).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('http://auth.test/auth/v1/settings', {
      headers: { apikey: 'key' },
    });
  });

  it('is off when the server has no SMS', async () => {
    await checkPhoneSignIn((async () => ({
      ok: true,
      json: async () => ({ external: { phone: false } }),
    })) as never);
    expect(usePhoneSignIn.getState().on).toBe(false);
  });

  it('stays unknown offline, and asks again next time', async () => {
    await checkPhoneSignIn((async () => {
      throw new Error('offline');
    }) as never);
    expect(usePhoneSignIn.getState().on).toBeNull();
  });
});
