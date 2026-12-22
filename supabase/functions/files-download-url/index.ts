// POST /files-download-url { document_ids } (03_API_DESIGN.md section 5.3): signed addresses for files
// the caller may see. Ones that are missing from the answer are deleted, not backed up or not theirs.
import { logProblem, serve } from '../_shared/log.ts';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { downloadUrl, type StorageConfig, storageConfig, URL_SECONDS } from '../_shared/storage.ts';
import { userClient } from '../_shared/supabase.ts';

const body = z.object({ document_ids: z.array(z.uuid()).min(1).max(50) });

export async function handle(req: Request, config: StorageConfig | null): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  if (!config) return fail('not_found', requestId);
  const over = await tooMany(supabase, 'files-download-url', requestId);
  if (over) return over;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));

  const { data, error } = await supabase
    .from('documents')
    .select('id, kind, file_key, mime_type, bytes, sha256')
    .in('id', parsed.data.document_ids)
    .eq('upload_state', 'uploaded')
    .is('deleted_at', null);
  if (error) {
    if (error.code === 'PGRST301') return fail('unauthenticated', requestId);
    logProblem(requestId, `files-download-url failed: ${error.code}`);
    return fail('internal', requestId);
  }
  const files = await Promise.all(
    data.map(async (d) => ({
      document_id: d.id,
      url: await downloadUrl(
        config,
        d.file_key,
        d.mime_type,
        `${d.kind}.${d.file_key.split('.').pop()}`,
      ),
      // So the phone can check what it got
      bytes: d.bytes,
      sha256: d.sha256,
    })),
  );
  return json(
    { files, expires_at: new Date(Date.now() + URL_SECONDS * 1000).toISOString() },
    requestId,
  );
}

if (import.meta.main)
  serve(
    'files-download-url',
    withCors((req) => handle(req, storageConfig())),
  );
