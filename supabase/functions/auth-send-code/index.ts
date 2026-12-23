// POST /auth-send-code, called by the auth server (its "Send SMS" hook) with each phone log-in code, which
// goes out on WhatsApp instead of SMS (03_API_DESIGN.md section 3). No user token here (verify_jwt is off in
// config.jsonc): the signature is the check. The auth server waits 5 seconds at most.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, newRequestId } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { hookSignatureValid } from '../_shared/hook.ts';
import { adminClient } from '../_shared/supabase.ts';
import { type CodeConfig, codeConfig, type Fetch, sendCode } from '../_shared/whatsapp.ts';

export interface Deps {
  config: CodeConfig | null;
  hookSecret: string;
  admin: () => SupabaseClient;
  fetcher: Fetch;
}

interface Payload {
  user?: { user_metadata?: { language?: string } };
  /** `phone` is where this code goes. While a number is being changed, `user.phone` is still the old one. */
  sms?: { otp?: string; phone?: string };
}

/**
 * The auth server reads a refusal from a 200 answer, and passes its status on: 429 is "Too many tries" in
 * the app and on the website, 422 "Couldn't send the code". It tries again by itself after a real 429 or 503.
 */
const answer = (requestId: string, error?: { http_code: number; message: string }) =>
  new Response(JSON.stringify(error ? { error } : {}), {
    headers: { 'Content-Type': 'application/json', 'X-Request-Id': requestId },
  });

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!deps.config || !deps.hookSecret) return fail('not_found', requestId);
  const body = await req.text();
  if (!(await hookSignatureValid(body, req.headers, deps.hookSecret))) {
    return fail('unauthenticated', requestId);
  }
  let payload: Payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return fail('invalid_request', requestId);
  }
  const phone = payload.sms?.phone?.replace(/^\+/, '') ?? '';
  const otp = payload.sms?.otp ?? '';
  if (!/^\d{6}$/.test(otp)) return fail('invalid_request', requestId);

  const notSent = { http_code: 422, message: 'The code could not be sent' };
  // Only India, whatever the app allows: other countries cost up to many times more
  if (!/^91[6-9]\d{9}$/.test(phone)) return answer(requestId, notSent);

  const { data, error } = await deps.admin().rpc('code_take', { to_phone: phone });
  // Without the count nothing is sent, as it is what keeps the bill small
  if (error) {
    logProblem(requestId, `code_take failed: ${error.code}`);
    return answer(requestId, notSent);
  }
  if (data !== 'ok') {
    if (data === 'all') logProblem(requestId, 'The daily limit of WhatsApp codes is reached');
    return answer(requestId, { http_code: 429, message: 'Too many codes. Try again later' });
  }
  const lang = payload.user?.user_metadata?.language === 'hi' ? 'hi' : 'en';
  const problem = await sendCode(deps.config, { phone, code: otp, lang }, deps.fetcher);
  if (!problem) return answer(requestId);
  logProblem(requestId, `WhatsApp code refused: ${problem}`);
  return answer(requestId, notSent);
}

if (import.meta.main) {
  serve('auth-send-code', (req) =>
    handle(req, {
      config: codeConfig(),
      hookSecret: Deno.env.get('SEND_SMS_HOOK_SECRET')?.trim() ?? '',
      admin: adminClient,
      fetcher: fetch,
    }),
  );
}
