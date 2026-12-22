// POST /cron-reminders (03_API_DESIGN.md section 11; FR-REM-4), called by the database every 15
// minutes. The database decides what is due and for which phones (claim_due_reminders,
// claim_new_bills, claim_due_whatsapp); this writes the words and hands them to Expo and WhatsApp.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail, json, newRequestId, sameSecret } from '../_shared/http.ts';
import { type Push, readReceipts, sendPushes } from '../_shared/push.ts';
import {
  dateText,
  type DueReminder,
  type Lang,
  reminderText,
  say,
} from '../_shared/reminderText.ts';
import { adminClient } from '../_shared/supabase.ts';
import { sendReminder, whatsappRemindersOn } from '../_shared/whatsapp.ts';

interface NewBills {
  token: string;
  lang: Lang;
  channel: string;
  title: string | null;
  bills: number;
}

export async function handle(
  req: Request,
  secret: string | undefined,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
  whatsapp: ReturnType<typeof whatsappRemindersOn> = null,
): Promise<Response> {
  const requestId = newRequestId();
  if (!secret) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!sameSecret(req.headers.get('X-Cron-Secret') ?? '', secret)) {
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
    else if (problem) logProblem(requestId, `push receipt: ${problem}`);
  }

  const due = await db.rpc('claim_due_reminders');
  const bills = await db.rpc('claim_new_bills');
  if (due.error || bills.error) {
    logProblem(requestId, `claim failed: ${(due.error ?? bills.error)!.code}`);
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
  let onWhatsApp = 0;
  if (whatsapp) {
    const { data, error: failed } = await db.rpc('claim_due_whatsapp');
    if (failed) logProblem(requestId, `claim_due_whatsapp failed: ${failed.code}`);
    for (const r of (data ?? []) as (Omit<DueReminder, 'token'> & {
      phone: string | null;
      wa_user_id: string;
    })[]) {
      const how = await sendReminder(
        whatsapp,
        r,
        {
          what: reminderText({ ...r, token: '' }).title,
          date: dateText(r.due_on, r.lang),
          lang: r.lang,
          open: r.item_id ? `item=${r.item_id}` : 'view=app',
        },
        fetcher as Parameters<typeof sendReminder>[3],
      );
      if (how === 'sent') onWhatsApp++;
      if (how !== 'retry') sent.add(r.reminder);
    }
  }
  const { error } = await db.rpc('reminders_sent', {
    sent: [...sent],
    dead_tokens: dead,
    tickets,
    read_tickets: read,
  });
  if (error) logProblem(requestId, `reminders_sent failed: ${error.code}`);
  return due.error || bills.error || error
    ? fail('internal', requestId)
    : json(
        { pushes: pushes.length, ok: results.filter((r) => r.ok).length, whatsapp: onWhatsApp },
        requestId,
      );
}

if (import.meta.main) {
  serve('cron-reminders', (req) =>
    handle(
      req,
      Deno.env.get('CRON_SECRET')?.trim() || undefined,
      adminClient,
      fetch,
      whatsappRemindersOn(),
    ),
  );
}
