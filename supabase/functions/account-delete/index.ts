// POST /account-delete { "confirm": "DELETE" } (03_API_DESIGN.md section 6; FR-SET-2): schedules
// the account's deletion. The profile is marked deleted now (the app stops syncing it), the user
// leaves family vaults, every session is signed out and sign-in is blocked. cron-purge erases the
// data after 30 days (with the hosted accounts).
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { callerId } from '../_shared/supabase.ts';

const body = z.object({ confirm: z.literal('DELETE') });
const ERASE_AFTER_DAYS = 30;

export async function handler(req: Request): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  const userId = callerId(req);
  if (!userId) return fail('unauthenticated', requestId);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail('invalid_request', requestId, { fields: { '(body)': 'Body must be JSON' } });
  }
  if (!body.safeParse(raw).success) {
    return fail('invalid_request', requestId, { fields: { confirm: 'Type DELETE to confirm' } });
  }

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const now = new Date();

  const steps = [
    admin.from('profiles').update({ deleted_at: now.toISOString() }).eq('id', userId),
    admin
      .from('vault_members')
      .update({ deleted_at: now.toISOString() })
      .eq('user_id', userId)
      .is('deleted_at', null),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) {
      console.error(`[${requestId}] account-delete failed: ${error.code}`);
      return fail('internal', requestId);
    }
  }
  // Block sign-in until the purge, and end every session on every phone
  const ban = await admin.auth.admin.updateUserById(userId, {
    ban_duration: `${ERASE_AFTER_DAYS * 24}h`,
  });
  if (ban.error) {
    console.error(`[${requestId}] account-delete ban failed`);
    return fail('internal', requestId);
  }
  const token = req.headers.get('Authorization')!.slice(7);
  await admin.auth.admin.signOut(token, 'global').catch(() => undefined);

  const eraseBy = new Date(now.getTime() + ERASE_AFTER_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return json({ scheduled: true, erase_by: eraseBy }, requestId);
}

if (import.meta.main) Deno.serve(handler);
