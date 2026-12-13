const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error(`bad key ${k}`);
    if (v.length > 2048) throw new Error('value too large');
    mockStore.set(k, v);
  },
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));

// eslint-disable-next-line import/first -- after the mock
import { secureStorage } from '@/lib/secureStorage';

describe('secure session storage', () => {
  beforeEach(() => mockStore.clear());

  it('stores a large session in chunks and reads it back', async () => {
    const session = JSON.stringify({
      access_token: 'x'.repeat(5000),
      user: { email: 'amit.k@gmail.com' },
    });
    await secureStorage.setItem('sb-127-auth-token', session);
    expect(await secureStorage.getItem('sb-127-auth-token')).toBe(session);
    expect(mockStore.get('sb-127-auth-token.n')).toBe('3');
  });

  it('replaces a value fully, removes it, and treats a half-written one as missing', async () => {
    await secureStorage.setItem('k', 'a'.repeat(4000));
    await secureStorage.setItem('k', 'short');
    expect(await secureStorage.getItem('k')).toBe('short');
    expect([...mockStore.keys()].sort()).toEqual(['k.0', 'k.n']);

    await secureStorage.removeItem('k');
    expect(await secureStorage.getItem('k')).toBeNull();
    expect(mockStore.size).toBe(0);

    mockStore.set('k.n', '2');
    mockStore.set('k.0', 'half');
    expect(await secureStorage.getItem('k')).toBeNull();
  });
});
