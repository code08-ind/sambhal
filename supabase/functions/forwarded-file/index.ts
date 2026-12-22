// GET /forwarded-file?id=<forwarded bill> (03_API_DESIGN.md section 10.5): the bill's file, for the
// user it was sent by. An emailed one was kept by the Email Worker (file_key). For WhatsApp, until file storage (R2) exists it comes straight from WhatsApp, which keeps
// received files for 7 days; after that the answer is 404 and the app asks to send the bill again.
import { logProblem, serve } from '../_shared/log.ts';
import { z } from 'zod';
import { fail, newRequestId } from '../_shared/http.ts';
import { fetchKept, type InboundConfig, inboundConfig } from '../_shared/inbound.ts';
import { tooMany } from '../_shared/rate.ts';
import { userClient } from '../_shared/supabase.ts';
import {
  type Fetch,
  fetchMedia,
  type WhatsAppConfig,
  whatsappConfig,
} from '../_shared/whatsapp.ts';

export async function handle(
  req: Request,
  config: WhatsAppConfig | null,
  fetcher: Fetch = fetch,
  email: InboundConfig | null = null,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  const over = await tooMany(supabase, 'forwarded-file', requestId);
  if (over) return over;
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get('id'));
  if (!id.success) return fail('invalid_request', requestId, { fields: { id: 'Not an id' } });

  // Read as the user, so row-level security decides whose bill it is
  const { data, error } = await supabase
    .from('forwarded_bills')
    .select('media_id, file_key, mime_type')
    .eq('id', id.data)
    .maybeSingle();
  if (error) {
    logProblem(requestId, `forwarded-file failed: ${error.code}`);
    return fail('internal', requestId);
  }
  if (!data?.mime_type) return fail('not_found', requestId);

  try {
    const file =
      data.file_key && email
        ? await fetchKept(email, data.file_key, fetcher as typeof fetch)
        : data.media_id && config
          ? await fetchMedia(config, data.media_id, fetcher)
          : 'gone';
    if (file === 'gone') return fail('not_found', requestId);
    if (file === 'too_large') return fail('too_large', requestId);
    return new Response(file.body, {
      headers: {
        'Content-Type': data.mime_type,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Request-Id': requestId,
      },
    });
  } catch (e) {
    logProblem(requestId, e instanceof Error ? e.message : 'download failed');
    return fail('internal', requestId);
  }
}

if (import.meta.main)
  serve('forwarded-file', (req) => handle(req, whatsappConfig(), fetch, inboundConfig()));
