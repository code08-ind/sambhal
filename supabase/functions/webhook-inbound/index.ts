// POST /webhook-inbound, called by our Cloudflare Email Worker (03_API_DESIGN.md section 10.2;
// FR-CAP-6). No user token here (verify_jwt is off in config.jsonc): the signature is the check.
// Answers { outcome }; the Worker drops the files and refuses the mail unless it is 'saved'.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { type InboundConfig, inboundConfig, signed } from '../_shared/inbound.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { adminClient } from '../_shared/supabase.ts';
import { BILL_MIMES } from '../_shared/whatsapp.ts';

const MAX_BODY = 64 * 1024;
const body = z.object({
  to: z.email().max(320),
  from: z.email().max(320),
  message_id: z.string().min(1).max(998),
  title: z.string().max(120).nullable(),
  body: z.string().max(4000).nullable(),
  received_at: z.iso.datetime(),
  files: z
    .array(
      z.object({
        file_key: z.string().regex(/^inbound\/[0-9a-f-]{36}\/\d+\.(pdf|jpg|png|webp)$/),
        file_name: z.string().max(200).nullable(),
        mime_type: z.enum(BILL_MIMES as [string, ...string[]]),
      }),
    )
    .max(5),
});

export async function handle(
  req: Request,
  config: InboundConfig | null,
  admin: () => SupabaseClient,
): Promise<Response> {
  const requestId = newRequestId();
  if (!config) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY)
    return fail('too_large', requestId);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return fail('too_large', requestId);
  if (!(await signed(req.headers, config.secret, raw))) return fail('unauthenticated', requestId);

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fail('invalid_request', requestId);
  }
  const parsed = body.safeParse(value);
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const at = parsed.data.to.lastIndexOf('@');
  if (parsed.data.to.slice(at + 1).toLowerCase() !== config.domain) {
    return json({ outcome: 'refused' }, requestId);
  }
  const { data, error } = await admin().rpc('email_receive', {
    msg: { ...parsed.data, to: parsed.data.to.slice(0, at) },
  });
  if (error) {
    logProblem(requestId, `email_receive failed: ${error.code}`);
    return fail('internal', requestId); // the Worker throws, and the mail server tries again later
  }
  return json({ outcome: data }, requestId);
}

if (import.meta.main) serve('webhook-inbound', (req) => handle(req, inboundConfig(), adminClient));
