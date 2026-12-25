// The account was deleted elsewhere: Welcome first, then the login ends (Settings without one looks different)
import { resetTo } from '@/lib/nav';
import { leaveIfEnded } from '../ended';
import { useSession } from '../session';

const mockOrder: string[] = [];
jest.mock('@/lib/nav', () => ({ resetTo: jest.fn((to: string) => void mockOrder.push(to)) }));
let mockError: { name: string; code?: string } | null = null;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: async () => ({ error: mockError }),
      signOut: async () => void mockOrder.push('signed out'),
    },
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockOrder.length = 0;
  useSession.setState({ session: { user: { id: 'u1' } } as never, ready: true });
});

it('opens Welcome before the login ends', async () => {
  mockError = { name: 'AuthApiError', code: 'user_not_found' };
  await leaveIfEnded();
  expect(mockOrder).toEqual(['/welcome', 'signed out']);
});

it('stays when the server only could not be reached', async () => {
  mockError = { name: 'AuthRetryableFetchError' };
  await leaveIfEnded();
  expect(resetTo).not.toHaveBeenCalled();
  expect(mockOrder).toEqual([]);
});
