// POST /cron-reminders (03_API_DESIGN.md section 11; FR-REM-4), called by the database every 15
// minutes. The database decides what is due and for which phones (claim_due_reminders,
// claim_new_bills); this writes the words and hands them to Expo.
import type { SupabaseClient } from '@supabase/supabase-js';
import { timingSafeEqual } from '@std/crypto/timing-safe-equal';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { type Push, readReceipts, sendPushes } from '../_shared/push.ts';
import { type DueReminder, type Lang, reminderText, say } from '../_shared/reminderText.ts';
import { adminClient } from '../_shared/supabase.ts';

interface NewBills {
  token: string;
  lang: Lang;
  channel: string;
  title: string | null;
  bills: number;
}

const bytes = (s: string) => new TextEncoder().encode(s);
const same = (a: string, b: string) => {
  const [x, y] = [bytes(a), bytes(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function handle(
  req: Request,
  secret: string | undefined,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (!secret) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!same(req.headers.get('X-Cron-Secret') ?? '', secret)) {
    return fail('unauthenticated', requestId);
  }
  const db = admin();
  const dead: string[] = [];

  // How the last ones went
  const read: string[] = [];
  const { data: waiting } = await db
    .from('push_tickets')
    .select('id, token')
    .lt('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
    .limit(1000);
  const tokens = new Map((waiting ?? []).map((t) => [t.id as string, t.token as string]));
  const receipts = await readReceipts([...tokens.keys()], fetcher).catch(
    () => new Map<string, string | null>(),
  );
  for (const [id, problem] of receipts) {
    read.push(id);
    if (problem === 'DeviceNotRegistered') dead.push(tokens.get(id)!);
    else if (problem) console.error(`[${requestId}] push receipt: ${problem}`);
  }

  const due = await db.rpc('claim_due_reminders');
  const bills = await db.rpc('claim_new_bills');
  if (due.error || bills.error) {
    console.error(`[${requestId}] claim failed: ${(due.error ?? bills.error)!.code}`);
  }
  const reminders = (due.data ?? []) as DueReminder[];
  const pushes: Push[] = reminders.map((r) => {
    const { title, body, url } = reminderText(r);
    return {
      to: r.token,
      title,
      body,
      data: { url, table: r.source, id: r.source_id },
      categoryId: r.source === 'renewals' ? 'renewal' : 'coverage',
    };
  });
  for (const b of (bills.data ?? []) as NewBills[]) {
    pushes.push({
      to: b.token,
      title: b.bills > 1 ? say(b.lang, 'newBills', { count: b.bills }) : say(b.lang, 'newBill'),
      body: b.title
        ? say(b.lang, 'newBillBody', { title: b.title })
        : say(b.lang, 'newBillNoTitle'),
      data: { url: '/forwarded' },
    });
  }

  const results = await sendPushes(pushes, fetcher);
  const tickets: { id: string; token: string }[] = [];
  const sent = new Set<string>();
  results.forEach((r, i) => {
    const token = pushes[i]!.to;
    if (r.ticket) tickets.push({ id: r.ticket, token });
    if (r.dead) dead.push(token);
    // Sent when any of the person's phones took it
    const reminder = reminders[i]?.reminder;
    if (r.ok && reminder) sent.add(reminder);
  });
  const { error } = await db.rpc('reminders_sent', {
    sent: [...sent],
    dead_tokens: dead,
    tickets,
    read_tickets: read,
  });
  if (error) console.error(`[${requestId}] reminders_sent failed: ${error.code}`);
  return due.error || bills.error || error
    ? fail('internal', requestId)
    : json({ pushes: pushes.length, ok: results.filter((r) => r.ok).length }, requestId);
}

if (import.meta.main) {
  Deno.serve((req) => handle(req, Deno.env.get('CRON_SECRET')?.trim() || undefined));
}
