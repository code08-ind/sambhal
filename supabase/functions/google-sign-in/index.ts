// Sign in with Google through our own address (03_API_DESIGN.md section 3), so that Google's page names
// Sambhal and not the database's address. Google sends its one-time code to SITE_URL/google, and here it is
// changed for an ID token, which takes the client's secret. The app or the website then signs in with that
// token; the auth server checks it, and that it was made for this very trip (the nonce).
// GET: where to start, or client_id null while this isn't set up. POST { code, verifier }: the token.
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { fieldErrors } from '../_shared/schemas.ts';

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function googleConfig(): GoogleConfig | null {
  const env = (name: string) => Deno.env.get(name)?.trim() ?? '';
  const clientId = env('GOOGLE_CLIENT_ID');
  const clientSecret = env('GOOGLE_CLIENT_SECRET');
  const site = env('SITE_URL').replace(/\/+$/, '');
  if (!clientId || !clientSecret || !site) return null;
  return { clientId, clientSecret, redirectUri: `${site}/google` };
}

const body = z.object({
  code: z.string().min(1).max(1000),
  // The secret of the one who started (PKCE): a code caught by somebody else is worth nothing
  verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
});

export async function handle(
  req: Request,
  config: GoogleConfig | null,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method === 'GET') {
    return json(
      { client_id: config?.clientId ?? null, redirect_uri: config?.redirectUri ?? null },
      requestId,
    );
  }
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!config) return fail('not_found', requestId);
  const read = body.safeParse(await req.json().catch(() => null));
  if (!read.success) return fail('invalid_request', requestId, fieldErrors(read.error));
  try {
    const res = await fetcher('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: read.data.code,
        code_verifier: read.data.verifier,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const said = (await res.json()) as { id_token?: unknown; error?: unknown };
    if (res.ok && typeof said.id_token === 'string') {
      return json({ id_token: said.id_token }, requestId);
    }
    // An old or used code, or somebody else's. Anything else is our settings.
    if (said.error === 'invalid_grant') return fail('forbidden', requestId);
    logProblem(
      requestId,
      `google-sign-in refused: ${res.status} ${String(said.error).slice(0, 40)}`,
    );
  } catch (e) {
    logProblem(requestId, `google-sign-in failed: ${e instanceof Error ? e.name : 'unknown'}`);
  }
  return fail('internal', requestId);
}

if (import.meta.main)
  serve(
    'google-sign-in',
    withCors((req) => handle(req, googleConfig())),
  );
