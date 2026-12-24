// Sign in with Google (FR-AUTH-1, 03_API_DESIGN.md section 3): Google's own page in the phone's browser,
// then back to the app with a one-time code. It comes back through our website's address when the server is
// set up for that (functions/google-sign-in), so that Google's page names Sambhal; else through the auth
// server. The server says which, so the app has no Google settings of its own.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { base64Url, type GoogleStart, googleUrl, hex } from '@sambhal/shared';
import {
  CryptoDigestAlgorithm,
  CryptoEncoding,
  digestStringAsync,
  getRandomBytes,
} from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { config, functionsUrl } from '@/lib/config';
import { fetchWithin, SYNC_MS } from '@/lib/limits';
import { type AuthErrorKey, authErrorKey } from './emailCode';
import { GOOGLE_RETURN } from './googleReturn';

export type GoogleResult =
  | { ok: true; session: Session; isNew: boolean }
  /** `error` null: they closed the page */
  | { ok: false; error: AuthErrorKey | null };

/**
 * A client for one trip to Google and back. PKCE: the code that comes back is worth nothing without the
 * secret kept here, so another app that catches the address can't use it. Its session goes to the app's
 * own client at the end.
 */
function oneTrip(): SupabaseClient {
  const kept = new Map<string, string>();
  return createClient(config.supabaseUrl, config.supabaseKey, {
    global: { fetch: fetchWithin(SYNC_MS) },
    auth: {
      flowType: 'pkce',
      storageKey: 'google',
      storage: {
        getItem: (k) => kept.get(k) ?? null,
        setItem: (k, v) => void kept.set(k, v),
        removeItem: (k) => void kept.delete(k),
      },
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

const options = {
  redirectTo: GOOGLE_RETURN,
  skipBrowserRedirect: true,
  // People share phones: let them choose the account each time
  queryParams: { prompt: 'select_account' },
};

async function visit(
  trip: SupabaseClient,
  url: string,
  app: SupabaseClient,
): Promise<GoogleResult> {
  const back = await openAuthSessionAsync(url, GOOGLE_RETURN);
  if (back.type !== 'success') return { ok: false, error: null };
  const said = new URLSearchParams(back.url.split(/[?#]/).slice(1).join('&'));
  const code = said.get('code');
  if (!code) {
    // "Cancel" on Google's page
    if (said.get('error') === 'access_denied' && !said.get('error_code'))
      return { ok: false, error: null };
    return { ok: false, error: problem({ code: said.get('error_code') ?? undefined }) };
  }
  const { data, error } = await trip.auth.exchangeCodeForSession(code);
  if (error) return { ok: false, error: problem(error) };
  const { access_token, refresh_token } = data.session;
  const set = await app.auth.setSession({ access_token, refresh_token });
  if (set.error || !set.data.session) return { ok: false, error: problem(set.error) };
  return { ok: true, session: set.data.session, isNew: justMade(set.data.session) };
}

const problem = (e: Parameters<typeof authErrorKey>[0]): AuthErrorKey => {
  if (e?.code === 'identity_already_exists') return 'errorGoogleTaken';
  if (e?.code === 'manual_linking_disabled' || e?.code === 'provider_disabled')
    return 'errorGoogle';
  const key = authErrorKey(e);
  // Without a word for it, authErrorKey blames the internet; here it is more often Google or the server
  return key === 'errorNetwork' && e?.code ? 'errorGoogle' : key;
};

/** The server makes an account for a Google address it doesn't know: made and signed in together */
export const justMade = ({ user }: Pick<Session, 'user'>): boolean =>
  !!user.last_sign_in_at &&
  Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(user.created_at)) < 30_000;

const ask = async (body?: object): Promise<Response | null> =>
  fetchWithin(SYNC_MS)(`${functionsUrl()}/google-sign-in`, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: config.supabaseKey, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => null);

/** The trip through our own address. Null when the server isn't set up for it. */
async function ownTrip(app: SupabaseClient, link: boolean): Promise<GoogleResult | null> {
  const res = await ask();
  const start = res?.ok ? ((await res.json()) as GoogleStart) : null;
  if (!start?.client_id || !start.redirect_uri) return null;
  // Three secrets for one trip: that the answer is ours, the code's, and the token's
  const random = () => hex(getRandomBytes(32));
  const [state, verifier, nonce] = [`app.${random()}`, random(), random()];
  const sha = (text: string, encoding: CryptoEncoding) =>
    digestStringAsync(CryptoDigestAlgorithm.SHA256, text, { encoding });
  const url = googleUrl(
    { client_id: start.client_id, redirect_uri: start.redirect_uri },
    {
      state,
      nonceHash: await sha(nonce, CryptoEncoding.HEX),
      challenge: base64Url(await sha(verifier, CryptoEncoding.BASE64)),
    },
  );
  const back = await openAuthSessionAsync(url, GOOGLE_RETURN);
  if (back.type !== 'success') return { ok: false, error: null };
  const said = new URLSearchParams(back.url.split('#')[0]!.split('?')[1] ?? '');
  if (said.get('error') === 'access_denied') return { ok: false, error: null };
  const code = said.get('code');
  if (!code || said.get('state') !== state) return { ok: false, error: 'errorGoogle' };
  const answer = await ask({ code, verifier });
  if (!answer) return { ok: false, error: 'errorNetwork' };
  if (!answer.ok) return { ok: false, error: 'errorGoogle' };
  const { id_token } = (await answer.json()) as { id_token: string };
  const token = { provider: 'google', token: id_token, nonce };
  const { data, error } = link
    ? await app.auth.linkIdentity(token)
    : await app.auth.signInWithIdToken(token);
  if (error || !data.session) return { ok: false, error: problem(error) };
  return { ok: true, session: data.session, isNew: justMade(data.session) };
}

export async function signInWithGoogle(app: SupabaseClient): Promise<GoogleResult> {
  const own = await ownTrip(app, false);
  if (own) return own;
  const trip = oneTrip();
  const { data, error } = await trip.auth.signInWithOAuth({ provider: 'google', options });
  if (error) return { ok: false, error: problem(error) };
  return visit(trip, data.url, app);
}

/** Adds a Google account, of any address, to the signed-in account */
export async function linkGoogle(app: SupabaseClient): Promise<GoogleResult> {
  const { data: now } = await app.auth.getSession();
  if (!now.session) return { ok: false, error: 'errorNetwork' };
  const own = await ownTrip(app, true);
  if (own) return own;
  const trip = oneTrip();
  const { access_token, refresh_token } = now.session;
  const same = await trip.auth.setSession({ access_token, refresh_token });
  if (same.error) return { ok: false, error: problem(same.error) };
  const { data, error } = await trip.auth.linkIdentity({ provider: 'google', options });
  if (error) return { ok: false, error: problem(error) };
  return visit(trip, data.url!, app);
}

/** The Google account's address, when one is linked. The server keeps at least one identity. */
export function googleOf(user: Session['user'] | undefined) {
  const identity = user?.identities?.find((i) => i.provider === 'google');
  if (!identity) return null;
  const email = identity.identity_data?.['email'];
  return {
    identity,
    email: typeof email === 'string' ? email : 'Google',
    removable: !!user?.email && user.identities!.length > 1,
  };
}

export async function removeGoogle(app: SupabaseClient): Promise<boolean> {
  const { data } = await app.auth.getUser();
  const linked = googleOf(data.user ?? undefined);
  if (!linked) return true;
  const { error } = await app.auth.unlinkIdentity(linked.identity);
  if (error) return false;
  await app.auth.refreshSession(); // the kept session still lists it
  return true;
}
