// POST /feedback-screenshot { feedback_id, mime_type, bytes, sha256 } (03_API_DESIGN.md section 5.5): a
// signed address to put the picture that goes with a message to the team (FR-SET-6). The message is
// saved first; only its writer can add one, and only once. Without an account (the website's form), whoever
// has the message's id is its writer: send_feedback gives it to nobody else.
// GET /feedback-screenshot?id= : a signed address to look at it, for the team's admin panel.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { downloadUrl, type StorageConfig, storageConfig, uploadUrl } from '../_shared/storage.ts';
import { adminClient, callerId, userClient } from '../_shared/supabase.ts';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
const PICTURES_A_DAY = 5;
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
  if (req.method === 'GET') return look(req, config, requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!config) return fail('not_found', requestId);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));
  const { feedback_id, ...file } = parsed.data;
  const name = `${feedback_id}-${file.sha256.slice(0, 16)}.${EXT[file.mime_type]}`;
  const supabase = userClient(req);
  if (!supabase) {
    const file_key = `feedback/web/${name}`;
    const { data: said, error } = await admin().rpc('feedback_web_picture', {
      id: feedback_id,
      file_key,
    });
    if (error) {
      logProblem(requestId, `feedback-screenshot failed: ${error.code}`);
      return fail('internal', requestId);
    }
    if (said === 'not_found' || said === 'forbidden' || said === 'rate_limited')
      return fail(said, requestId);
    const { url, headers } = await uploadUrl(config, { ...file, file_key });
    return json({ upload_url: url, headers }, requestId);
  }
  const slow = await tooMany(supabase, 'feedback-screenshot', requestId);
  if (slow) return slow;

  // Read as the user: row-level security shows people only their own messages
  const { data, error } = await supabase
    .from('feedback')
    .select('screenshot_key')
    .eq('id', feedback_id)
    .maybeSingle();
  if (error) return fail(error.code === 'PGRST301' ? 'unauthenticated' : 'internal', requestId);
  if (!data) return fail('not_found', requestId);

  // The same picture asked for again (the first answer was lost) gets the same place
  const file_key = `feedback/${callerId(req)}/${name}`;
  if (data.screenshot_key && data.screenshot_key !== file_key) return fail('forbidden', requestId);
  if (!data.screenshot_key) {
    // Each can be 5 MB, and they stay as long as the account does. The time is the server's own.
    const { count } = await admin()
      .from('feedback')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', callerId(req))
      .not('screenshot_key', 'is', null)
      .gt('created_at', new Date(Date.now() - 86_400_000).toISOString());
    if ((count ?? 0) >= PICTURES_A_DAY) return fail('rate_limited', requestId);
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

/** The database says whether this is somebody on the team who typed their code (admin_check) */
async function look(req: Request, config: StorageConfig | null, requestId: string) {
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get('id'));
  if (!id.success) return fail('invalid_request', requestId);
  const { data: key, error } = await supabase.rpc('admin_screenshot', { id: id.data });
  if (error) {
    if (error.code === 'PGRST301') return fail('unauthenticated', requestId);
    if (error.code === '42501') return fail('forbidden', requestId);
    logProblem(requestId, `feedback-screenshot failed: ${error.code}`);
    return fail('internal', requestId);
  }
  const mime = Object.entries(EXT).find(([, ext]) => String(key).endsWith(`.${ext}`))?.[0];
  if (!config || !key || !mime) return fail('not_found', requestId);
  return json({ url: await downloadUrl(config, key, mime, 'screenshot') }, requestId);
}

if (import.meta.main)
  serve(
    'feedback-screenshot',
    withCors((req) => handle(req, storageConfig())),
  );
