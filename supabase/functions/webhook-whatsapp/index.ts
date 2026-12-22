// GET and POST /webhook-whatsapp, called by Meta (03_API_DESIGN.md section 10.3; FR-CAP-10).
// No user token here (verify_jwt is off in config.jsonc): the signature is the check.
// Files are fetched after the answer, which must be quick, and kept in the storage once there is one:
// WhatsApp has them for 7 days only.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { putFile, type StorageConfig, storageConfig } from '../_shared/storage.ts';
import { adminClient } from '../_shared/supabase.ts';
import {
  type Fetch,
  fetchMedia,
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
  /** Without it a bill's file stays with WhatsApp */
  storage?: StorageConfig | null;
  admin: () => SupabaseClient;
  fetcher: Fetch;
  /** Keeps the function alive for work after the answer */
  background: (work: Promise<unknown>) => void;
}

/** Copies a bill's file to the storage. Until (or unless) that works, forwarded-file asks WhatsApp. */
async function keep(deps: Deps, config: WhatsAppConfig, storage: StorageConfig, msg: Incoming) {
  const media = await fetchMedia(config, msg.media_id!, deps.fetcher);
  if (typeof media === 'string') return;
  // Beside the emailed ones, so the same rules delete it (workers/email-inbound/README.md)
  const key = `inbound/wa-${crypto.randomUUID()}`;
  const body = await media.arrayBuffer();
  await putFile(storage, key, msg.mime_type!, body, deps.fetcher as typeof fetch);
  const { error } = await deps
    .admin()
    .from('forwarded_bills')
    .update({ file_key: key })
    .eq('media_id', msg.media_id!)
    .is('file_key', null);
  if (error) throw new Error(`file not noted: ${error.code}`);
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
      if ((data as Outcome).outcome === 'saved' && msg.media_id && deps.storage) {
        deps.background(
          keep(deps, config, deps.storage, msg).catch((e) =>
            logProblem(requestId, e instanceof Error ? e.message : 'keeping failed'),
          ),
        );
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
      storage: storageConfig(),
      admin: adminClient,
      fetcher: fetch,
      background: (work) => EdgeRuntime.waitUntil(work),
    }),
  );
}
