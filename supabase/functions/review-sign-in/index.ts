// POST /review-sign-in { code }: the log-in of Google Play's reviewers, who can't read an emailed code
// (03_API_DESIGN.md section 3). For one address only, with a code that is always the same, kept in
// REVIEW_CODE; without it this is off. The answer is a one-time token, which the app gives to the auth
// server as it does with any code.
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId, sameSecret, withCors } from '../_shared/http.ts';
import { logProblem, serve } from '../_shared/log.ts';
import { adminClient } from '../_shared/supabase.ts';

/** As in packages/shared/src/review.ts */
export const REVIEW_EMAIL = 'play-review@roznio.com';

export function reviewCode(): string | null {
  const code = Deno.env.get('REVIEW_CODE')?.trim() ?? '';
  return /^\d{6}$/.test(code) ? code : null;
}

const body = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function handle(
  req: Request,
  code: string | null,
  admin: () => SupabaseClient,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!code) return fail('not_found', requestId);
  const read = body.safeParse(await req.json().catch(() => null));
  if (!read.success) return fail('invalid_request', requestId);

  const db = admin();
  const problem = (what: string, error: { code?: string }) => {
    logProblem(requestId, `review-sign-in ${what} failed: ${error.code ?? 'unknown'}`);
    return fail('internal', requestId);
  };
  // Counted before the code is looked at; without the count nobody gets in
  const room = await db.rpc('review_take');
  if (room.error) return problem('count', room.error);
  if (room.data !== true) return fail('rate_limited', requestId);
  if (!sameSecret(read.data.code, code)) return fail('forbidden', requestId);

  // A reviewer may have tried "Delete account". That one waits to be erased under another address, and the
  // next reviewer starts with a new one.
  const gone = await db.rpc('review_deleted', { address: REVIEW_EMAIL });
  if (gone.error) return problem('look', gone.error);
  if (gone.data) {
    const moved = await db.auth.admin.updateUserById(gone.data as string, {
      email: REVIEW_EMAIL.replace('@', `-${gone.data}@`),
      email_confirm: true,
    });
    if (moved.error) return problem('move', moved.error);
  }
  // Makes the account when there is none
  const link = await db.auth.admin.generateLink({ type: 'magiclink', email: REVIEW_EMAIL });
  if (link.error) return problem('link', link.error);
  const plan = await db.rpc('review_plan', { uid: link.data.user.id });
  if (plan.error) return problem('plan', plan.error);
  return json({ token_hash: link.data.properties.hashed_token }, requestId);
}

if (import.meta.main)
  serve(
    'review-sign-in',
    withCors((req) => handle(req, reviewCode(), adminClient)),
  );
