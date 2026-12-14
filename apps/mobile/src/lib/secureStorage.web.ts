// Web preview only (the phone app uses Keychain / Keystore). The browser has no secure store, so the
// session lives in localStorage. The real web dashboard (apps/web) has its own sign-in.
export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    return globalThis.localStorage?.getItem(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    globalThis.localStorage?.setItem(key, value);
  },
  async removeItem(key: string): Promise<void> {
    globalThis.localStorage?.removeItem(key);
  },
};
