import { expect, it } from 'vitest';
import { backFromGoogle, justMade } from './google';

it('reads what the address says on the way back', () => {
  expect(backFromGoogle('?view=family')).toBeNull();
  expect(backFromGoogle('?code=abc')).toEqual({ code: 'abc' });
  expect(backFromGoogle('?code=abc&state=en.1')).toEqual({ code: 'abc', state: 'en.1' });
  expect(backFromGoogle('?error=access_denied')).toEqual({ problem: null });
  expect(backFromGoogle('?error=access_denied&error_code=user_banned')).toEqual({
    problem: 'erased',
  });
  expect(backFromGoogle('?error=server_error&error_code=bad')).toEqual({ problem: 'google' });
});

it('knows an account that was just made', () => {
  const created_at = '2026-12-23T10:00:00Z';
  expect(justMade({ created_at, last_sign_in_at: '2026-12-23T10:00:01Z' })).toBe(true);
  expect(justMade({ created_at, last_sign_in_at: '2026-12-24T10:00:00Z' })).toBe(false);
});
