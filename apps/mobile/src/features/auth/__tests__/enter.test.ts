import { loadConsents, recordSignUpNotice } from '@/features/settings/account';
import { enter } from '../enter';

jest.mock('@/features/settings/account', () => ({
  loadConsents: jest.fn(async () => ({})),
  recordSignUpNotice: jest.fn(async () => undefined),
}));
jest.mock('@/features/welcome/Greeting', () => ({ showGreeting: jest.fn() }));
jest.mock('@/lib/nav', () => ({ resetTo: jest.fn() }));
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { getUser: async () => ({ data: { user: null } }) } },
}));

beforeEach(() => jest.clearAllMocks());

test('logging in brings back what they had agreed to', async () => {
  await enter(false);
  expect(loadConsents).toHaveBeenCalledTimes(1);
  expect(recordSignUpNotice).not.toHaveBeenCalled();
});

test('a new account has agreed to nothing yet but the notice', async () => {
  await enter(true);
  expect(recordSignUpNotice).toHaveBeenCalledTimes(1);
  expect(loadConsents).not.toHaveBeenCalled();
});
