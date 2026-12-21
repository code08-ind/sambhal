import { create } from 'zustand';
import { config } from '@/lib/config';

// Whether phone sign-in is on is the auth server's to say: off until there is an SMS sender. Asked for
// once a run, when a sign-in screen opens; unknown (null) shows email only.
export const usePhoneSignIn = create<{ on: boolean | null }>(() => ({ on: null }));

let asking: Promise<void> | null = null;
export function checkPhoneSignIn(fetcher: typeof fetch = fetch): Promise<void> {
  if (usePhoneSignIn.getState().on !== null || !config.supabaseUrl) return Promise.resolve();
  asking ??= fetcher(`${config.supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: config.supabaseKey },
  })
    .then(async (res) => {
      if (!res.ok) return;
      const body = (await res.json()) as { external?: { phone?: boolean } };
      usePhoneSignIn.setState({ on: body.external?.phone === true });
    })
    .catch(() => undefined)
    .finally(() => {
      asking = null;
    });
  return asking;
}
