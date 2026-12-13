// Session storage for Supabase Auth in the phone's Keychain / Keystore (03_API_DESIGN.md section 3).
// Secure Store values should stay under about 2 KB, and a session is often bigger, so each value is
// split into chunks: `<key>.n` holds the chunk count, `<key>.0`, `<key>.1`, ... hold the parts.
import * as SecureStore from 'expo-secure-store';

const CHUNK = 1800;
// Secure Store keys allow only letters, digits, ".", "-" and "_"
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safe(key);
    const count = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!count) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(`${k}.${i}`);
      if (part === null) return null; // half-written value: treat as signed out
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    const k = safe(key);
    await secureStorage.removeItem(key);
    const count = Math.max(1, Math.ceil(value.length / CHUNK));
    for (let i = 0; i < count; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(`${k}.n`, String(count)); // last, so a partial write reads as missing
  },

  async removeItem(key: string): Promise<void> {
    const k = safe(key);
    const count = Number(await SecureStore.getItemAsync(`${k}.n`));
    await SecureStore.deleteItemAsync(`${k}.n`);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  },
};
