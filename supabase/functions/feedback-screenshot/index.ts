// POST /feedback-screenshot { feedback_id, mime_type, bytes, sha256 } (03_API_DESIGN.md section 5.5): a
// signed address to put the picture that goes with a message to the team (FR-SET-6). The message is
// saved first; only its writer can add one, and only once.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { type StorageConfig, storageConfig, uploadUrl } from '../_shared/storage.ts';
import { adminClient, callerId, userClient } from '../_shared/supabase.ts';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
const body = z.object({
  feedback_id: z.uuid(),
  mime_type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  bytes: z
    .int()
    .min(1)
    .max(5 * 1024 * 1024),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

export async function handle(
  req: Request,
  config: StorageConfig | null,
  admin: () => SupabaseClient = adminClient,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  if (!config) return fail('not_found', requestId);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const slow = await tooMany(supabase, 'feedback-screenshot', requestId);
  if (slow) return slow;
  const { feedback_id, ...file } = parsed.data;

  // Read as the user: row-level security shows people only their own messages
  const { data, error } = await supabase
    .from('feedback')
    .select('screenshot_key')
    .eq('id', feedback_id)
    .maybeSingle();
  if (error) return fail(error.code === 'PGRST301' ? 'unauthenticated' : 'internal', requestId);
  if (!data) return fail('not_found', requestId);

  // The same picture asked for again (the first answer was lost) gets the same place
  const file_key = `feedback/${callerId(req)}/${feedback_id}-${file.sha256.slice(0, 16)}.${EXT[file.mime_type]}`;
  if (data.screenshot_key && data.screenshot_key !== file_key) return fail('forbidden', requestId);
  if (!data.screenshot_key) {
    const saved = await admin()
      .from('feedback')
      .update({ screenshot_key: file_key })
      .eq('id', feedback_id)
      .is('screenshot_key', null);
    if (saved.error) {
      logProblem(requestId, `feedback-screenshot failed: ${saved.error.code}`);
      return fail('internal', requestId);
    }
  }
  const { url, headers } = await uploadUrl(config, { ...file, file_key });
  return json({ upload_url: url, headers }, requestId);
}

if (import.meta.main)
  serve(
    'feedback-screenshot',
    withCors((req) => handle(req, storageConfig())),
  );
