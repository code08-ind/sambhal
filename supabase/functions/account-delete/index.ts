// POST /account-delete { "confirm": "DELETE" } (03_API_DESIGN.md section 6; FR-SET-2): schedules
// the account's deletion. The profile is marked deleted now (the app stops syncing it), the user
// leaves family vaults, every session is signed out and sign-in is blocked. cron-purge erases the
// data after 30 days (with the hosted accounts).
import { logProblem, serve } from '../_shared/log.ts';
import { z } from 'zod';
import { fail, json, newRequestId, withCors } from '../_shared/http.ts';
import { razorpayConfig, running, stop } from '../_shared/razorpay.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';

const body = z.object({ confirm: z.literal('DELETE') });
const ERASE_AFTER_DAYS = 30;

export async function handler(req: Request): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  // The auth server checks the token itself: what follows runs with full access
  const caller = userClient(req);
  const userId = caller && (await caller.auth.getUser()).data.user?.id;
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

  const admin = adminClient();
  const now = new Date();

  // Nobody may be charged for an account that is going. If that can't be stopped, nothing is deleted yet
  // and they are asked to try again.
  const payments = razorpayConfig();
  if (payments) {
    try {
      for (const s of await running(payments, admin, userId)) {
        if (!s.cancel_at_end) await stop(payments, admin, s.id);
      }
    } catch {
      logProblem(requestId, 'account-delete could not stop a subscription');
      return fail('internal', requestId);
    }
  }

  const steps = [
    // The family keeps its vault: ownership passes on before the user leaves it
    admin.rpc('family_on_account_delete', { uid: userId }),
    admin.from('profiles').update({ deleted_at: now.toISOString() }).eq('id', userId),
    admin
      .from('vault_members')
      .update({ deleted_at: now.toISOString() })
      .eq('user_id', userId)
      .is('deleted_at', null),
    // Bills sent by email or on WhatsApp stop at once, and the number can be used with another account
    admin.from('whatsapp_links').delete().eq('user_id', userId),
    admin.from('inbound_addresses').delete().eq('user_id', userId),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) {
      logProblem(requestId, `account-delete failed: ${error.code}`);
      return fail('internal', requestId);
    }
  }
  // Block sign-in until the purge, and end every session on every phone
  const ban = await admin.auth.admin.updateUserById(userId, {
    ban_duration: `${ERASE_AFTER_DAYS * 24}h`,
  });
  if (ban.error) {
    logProblem(requestId, 'account-delete ban failed');
    return fail('internal', requestId);
  }
  const token = req.headers.get('Authorization')!.slice(7);
  await admin.auth.admin.signOut(token, 'global').catch(() => undefined);

  const eraseBy = new Date(now.getTime() + ERASE_AFTER_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return json({ scheduled: true, erase_by: eraseBy }, requestId);
}

if (import.meta.main) serve('account-delete', withCors(handler));
