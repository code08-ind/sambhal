// Sign in with Google for the dashboard: this tab goes to Google through the auth server and comes back
// to the same page with a one-time code. PKCE, so the address never carries the session itself.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { NOTICE_VERSION } from '@sambhal/shared';
import { authProblem, type AuthProblem } from './auth';
import { site } from './site';

/** Only for the trip: its secret waits in this tab, and the session then goes to the dashboard's client */
const trip = () =>
  createClient(site.supabaseUrl!, site.supabaseKey!, {
    auth: {
      flowType: 'pkce',
      storage: window.sessionStorage,
      storageKey: 'sambhal-google',
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

/** Leaves this page. Returns only when that didn't work. */
export async function goToGoogle(): Promise<AuthProblem> {
  const { error } = await trip().auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
      queryParams: { prompt: 'select_account' }, // shared computers
    },
  });
  if (error) return authProblem(error);
  return new Promise(() => undefined); // the browser is on its way
}

/** What the address says on the way back, or null when this isn't one */
export function backFromGoogle(
  search: string,
): { code: string } | { problem: AuthProblem | null } | null {
  const q = new URLSearchParams(search);
  const code = q.get('code');
  if (code) return { code };
  if (!q.has('error')) return null;
  const why = q.get('error_code');
  // "Cancel" on Google's page is no problem
  if (!why && q.get('error') === 'access_denied') return { problem: null };
  return { problem: why === 'user_banned' ? 'erased' : 'google' };
}

/** Signs the dashboard in with the code. Null when done. */
export async function finishGoogle(db: SupabaseClient, code: string): Promise<AuthProblem | null> {
  const from = trip();
  const { data, error } = await from.auth.exchangeCodeForSession(code);
  if (error) return error.code === 'user_banned' ? 'erased' : 'google';
  const { access_token, refresh_token } = data.session;
  const set = await db.auth.setSession({ access_token, refresh_token });
  window.sessionStorage.removeItem('sambhal-google');
  if (set.error) return 'google';
  if (justMade(data.session.user)) {
    // Proof of the notice under the button (DPDP Act), as the app keeps
    await db.from('consents').insert({
      user_id: data.session.user.id,
      purpose: 'account',
      granted: true,
      notice_version: NOTICE_VERSION,
    });
  }
  return null;
}

/** The server makes an account for a Google address it doesn't know: made and signed in together */
export const justMade = (user: Pick<User, 'created_at' | 'last_sign_in_at'>): boolean =>
  !!user.last_sign_in_at &&
  Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(user.created_at)) < 30_000;
