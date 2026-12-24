// Sign in with Google for the dashboard: this tab goes to Google and comes back to the same page with a
// one-time code: through /google (worker.ts) when the server is set up for that, so that Google's page names
// Sambhal, else through the auth server. PKCE, so the address never carries the session itself.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  base64Url,
  type GoogleFrom,
  type GoogleStart,
  googleUrl,
  hex,
  NOTICE_VERSION,
} from '@sambhal/shared';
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

const OWN = 'sambhal-google-own';
interface OwnTrip {
  state: string;
  verifier: string;
  nonce: string;
}

const ask = (body?: object) =>
  fetch(`${site.supabaseUrl}/functions/v1/google-sign-in`, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: site.supabaseKey!, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => null);

/** Google's page for a trip through our own address; null when the server isn't set up for it */
async function ownPage(from: GoogleFrom): Promise<string | null> {
  const res = await ask();
  const start = res?.ok ? ((await res.json()) as GoogleStart) : null;
  if (!start?.client_id || !start.redirect_uri) return null;
  const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
  const sha = async (words: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words)));
  const own: OwnTrip = { state: `${from}.${random()}`, verifier: random(), nonce: random() };
  window.sessionStorage.setItem(OWN, JSON.stringify(own));
  return googleUrl(
    { client_id: start.client_id, redirect_uri: start.redirect_uri },
    {
      state: own.state,
      nonceHash: hex(await sha(own.nonce)),
      challenge: base64Url(btoa(String.fromCharCode(...(await sha(own.verifier))))),
    },
  );
}

/** Leaves this page. Returns only when that didn't work. */
export async function goToGoogle(): Promise<AuthProblem> {
  window.sessionStorage.removeItem(OWN);
  const page = await ownPage(window.location.pathname.startsWith('/hi') ? 'hi' : 'en');
  if (page) {
    window.location.assign(page);
    return new Promise(() => undefined); // the browser is on its way
  }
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
): { code: string; state?: string } | { problem: AuthProblem | null } | null {
  const q = new URLSearchParams(search);
  const code = q.get('code');
  const state = q.get('state');
  if (code) return state ? { code, state } : { code };
  if (!q.has('error')) return null;
  const why = q.get('error_code');
  // "Cancel" on Google's page is no problem
  if (!why && q.get('error') === 'access_denied') return { problem: null };
  return { problem: why === 'user_banned' ? 'erased' : 'google' };
}

/** Signs the dashboard in with the code. Null when done. */
export async function finishGoogle(
  db: SupabaseClient,
  { code, state }: { code: string; state?: string },
): Promise<AuthProblem | null> {
  const kept = window.sessionStorage.getItem(OWN);
  window.sessionStorage.removeItem(OWN);
  if (kept) {
    const own = JSON.parse(kept) as OwnTrip;
    // An answer nobody here asked for
    if (state !== own.state) return 'google';
    const res = await ask({ code, verifier: own.verifier });
    if (!res) return 'failed';
    if (!res.ok) return 'google';
    const { id_token } = (await res.json()) as { id_token: string };
    const { data, error } = await db.auth.signInWithIdToken({
      provider: 'google',
      token: id_token,
      nonce: own.nonce,
    });
    if (error) return error.code === 'user_banned' ? 'erased' : 'google';
    await noteNew(db, data.user);
    return null;
  }
  const from = trip();
  const { data, error } = await from.auth.exchangeCodeForSession(code);
  if (error) return error.code === 'user_banned' ? 'erased' : 'google';
  const { access_token, refresh_token } = data.session;
  const set = await db.auth.setSession({ access_token, refresh_token });
  window.sessionStorage.removeItem('sambhal-google');
  if (set.error) return 'google';
  await noteNew(db, data.session.user);
  return null;
}

/** For an account just made: proof of the notice under the button (DPDP Act), as the app keeps */
async function noteNew(db: SupabaseClient, user: User) {
  if (!justMade(user)) return;
  await db.from('consents').insert({
    user_id: user.id,
    purpose: 'account',
    granted: true,
    notice_version: NOTICE_VERSION,
  });
}

/** The server makes an account for a Google address it doesn't know: made and signed in together */
export const justMade = (user: Pick<User, 'created_at' | 'last_sign_in_at'>): boolean =>
  !!user.last_sign_in_at &&
  Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(user.created_at)) < 30_000;
