// POST /webhook-razorpay, called by Razorpay (03_API_DESIGN.md section 10.1). No user token here (verify_jwt
// is off in config.jsonc): the signature is the check. What the notice says isn't used, only which
// subscription it is about; Razorpay is then asked. Any answer but 200 makes it try again.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { type RazorpayConfig, razorpayConfig, refresh, signatureOk } from '../_shared/razorpay.ts';
import { adminClient } from '../_shared/supabase.ts';

const MAX_BYTES = 200_000;

export async function handle(
  req: Request,
  config: RazorpayConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (!config?.webhookSecret) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BYTES) {
    return fail('too_large', requestId);
  }
  const raw = new Uint8Array(await req.arrayBuffer());
  if (!(await signatureOk(raw, req.headers.get('X-Razorpay-Signature'), config.webhookSecret))) {
    return fail('unauthenticated', requestId);
  }
  let id: unknown;
  try {
    id = JSON.parse(new TextDecoder().decode(raw))?.payload?.subscription?.entity?.id;
  } catch {
    return fail('invalid_request', requestId);
  }
  // Another kind of notice
  if (typeof id !== 'string' || !/^sub_[A-Za-z0-9]{1,40}$/.test(id)) {
    return json({ outcome: 'ignored' }, requestId);
  }
  try {
    const known = await refresh(config, admin(), id, fetcher);
    return json({ outcome: known ? 'ok' : 'ignored' }, requestId);
  } catch (e) {
    logProblem(
      requestId,
      `webhook-razorpay failed: ${e instanceof Error ? `${e.name}: ${e.message}` : 'unknown'}`,
    );
    return fail('internal', requestId);
  }
}

if (import.meta.main) serve('webhook-razorpay', (req) => handle(req, razorpayConfig()));
