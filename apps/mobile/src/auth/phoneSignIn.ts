import { create } from 'zustand';
import { config } from '@/lib/config';

// Whether phone and Google sign-in are on is the auth server's to say: off until there is an SMS sender,
// and a Google client. Asked for once a run, when a sign-in screen opens; unknown (null) shows email only.
export const usePhoneSignIn = create<{ on: boolean | null }>(() => ({ on: null }));
export const useGoogleSignIn = create<{ on: boolean | null }>(() => ({ on: null }));

let asking: Promise<void> | null = null;
export function checkPhoneSignIn(fetcher: typeof fetch = fetch): Promise<void> {
  if (usePhoneSignIn.getState().on !== null || !config.supabaseUrl) return Promise.resolve();
  asking ??= fetcher(`${config.supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: config.supabaseKey },
  })
    .then(async (res) => {
      if (!res.ok) return;
      const body = (await res.json()) as { external?: { phone?: boolean; google?: boolean } };
      usePhoneSignIn.setState({ on: body.external?.phone === true });
      useGoogleSignIn.setState({ on: body.external?.google === true });
    })
    .catch(() => undefined)
    .finally(() => {
      asking = null;
    });
  return asking;
}
