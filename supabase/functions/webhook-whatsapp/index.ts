// GET and POST /webhook-whatsapp, called by Meta (03_API_DESIGN.md section 10.3; FR-CAP-10).
// No user token here (verify_jwt is off in config.jsonc): the signature is the check.
// Files aren't downloaded now, so the answer is quick; forwarded-file fetches them on Review.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { adminClient } from '../_shared/supabase.ts';
import {
  type Fetch,
  type Incoming,
  type Outcome,
  readMessage,
  replyFor,
  sendReply,
  signatureValid,
  type WaMessage,
  type WhatsAppConfig,
  whatsappConfig,
} from '../_shared/whatsapp.ts';

interface Payload {
  entry?: {
    changes?: {
      field?: string;
      value?: { metadata?: { phone_number_id?: string }; messages?: WaMessage[] };
    }[];
  }[];
}

export interface Deps {
  config: WhatsAppConfig | null;
  admin: () => SupabaseClient;
  fetcher: Fetch;
  /** Keeps the function alive for work after the answer */
  background: (work: Promise<unknown>) => void;
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const requestId = newRequestId();
  const { config } = deps;
  if (!config) return fail('not_found', requestId);

  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams;
    if (q.get('hub.mode') !== 'subscribe' || q.get('hub.verify_token') !== config.verifyToken) {
      return fail('forbidden', requestId);
    }
    return new Response(q.get('hub.challenge') ?? '', {
      headers: { 'Content-Type': 'text/plain' },
    });
  }
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);

  const raw = new Uint8Array(await req.arrayBuffer());
  if (!(await signatureValid(raw, req.headers.get('X-Hub-Signature-256'), config.appSecret))) {
    return fail('unauthenticated', requestId);
  }
  let payload: Payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return fail('invalid_request', requestId);
  }

  const messages = (payload.entry ?? [])
    .flatMap((e) => e.changes ?? [])
    .filter(
      (c) => c.field === 'messages' && c.value?.metadata?.phone_number_id === config.phoneNumberId,
    )
    .flatMap((c) => c.value?.messages ?? [])
    .map(readMessage)
    .filter((m): m is Incoming => m !== null);

  let failed = false;
  if (messages.length) {
    const admin = deps.admin();
    for (const msg of messages) {
      const { data, error } = await admin.rpc('whatsapp_receive', { msg });
      if (error) {
        logProblem(requestId, `whatsapp_receive failed: ${error.code}`);
        failed = true; // the others still count; Meta sends all again and those are skipped as repeats
        continue;
      }
      const text = replyFor(data as Outcome, msg.title);
      if (text) {
        deps.background(
          sendReply(config, msg, text, deps.fetcher).catch((e) =>
            logProblem(requestId, e instanceof Error ? e.message : 'reply failed'),
          ),
        );
      }
    }
  }
  return failed ? fail('internal', requestId) : json({ ok: true }, requestId);
}

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

if (import.meta.main) {
  serve('webhook-whatsapp', (req) =>
    handle(req, {
      config: whatsappConfig(),
      admin: adminClient,
      fetcher: fetch,
      background: (work) => EdgeRuntime.waitUntil(work),
    }),
  );
}
