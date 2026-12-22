// GET and POST /files-upload-url (03_API_DESIGN.md section 5.1). GET: is file backup on, and how much
// storage is used. POST { document_id }: a signed address to put that document's file in storage.
// The document's row must have synced first; type, size and fingerprint come from it.
import { logProblem, serve } from '../_shared/log.ts';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { secondsToWait } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { type StorageConfig, storageConfig, uploadUrl, URL_SECONDS } from '../_shared/storage.ts';
import { PG_FORBIDDEN, userClient } from '../_shared/supabase.ts';

const body = z.object({ document_id: z.uuid() });

export async function handle(req: Request, config: StorageConfig | null): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);

  if (req.method === 'GET') {
    if (!config) return json({ available: false }, requestId);
    const { data, error } = await supabase.rpc('storage_usage');
    if (error) return fail(error.code === 'PGRST301' ? 'unauthenticated' : 'internal', requestId);
    return json({ available: true, ...data }, requestId);
  }
  if (!config) return fail('not_found', requestId);
  // The app knows this answer: the bill stays in line for the next backup. An error would mark it as failed.
  if (await secondsToWait(supabase, 'files-upload-url', requestId)) {
    return json({ outcome: 'wait' }, requestId);
  }

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const { data, error } = await supabase.rpc('file_upload_start', {
    doc: parsed.data.document_id,
  });
  if (error) {
    if (error.code === PG_FORBIDDEN || error.code === 'PGRST301')
      return fail('unauthenticated', requestId);
    logProblem(requestId, `file_upload_start failed: ${error.code}`);
    return fail('internal', requestId);
  }
  if (data.outcome === 'not_found') return fail('not_found', requestId);
  // Refusals the app words itself: 200 with an outcome
  if (data.outcome !== 'ok') return json(data, requestId);
  const { url, headers } = await uploadUrl(config, data);
  return json(
    {
      outcome: 'ok',
      upload_url: url,
      method: 'PUT',
      headers,
      file_key: data.file_key,
      expires_at: new Date(Date.now() + URL_SECONDS * 1000).toISOString(),
    },
    requestId,
  );
}

if (import.meta.main)
  serve(
    'files-upload-url',
    withCors((req) => handle(req, storageConfig())),
  );
