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

type WhatsAppReminder = Omit<DueReminder, 'token'> & { phone: string | null; wa_user_id: string };

/**
 * No new batch after this: the database waits a minute for the answer (call_cron). What was claimed and
 * not sent by then is claimed again by a later run.
 */
const WORK_MS = 40_000;
const PUSH_BATCH = 100;
const WHATSAPP_AT_ONCE = 10;

export async function handle(
  req: Request,
  secret: string | undefined,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
  whatsapp: ReturnType<typeof whatsappRemindersOn> = null,
  now: () => number = Date.now,
): Promise<Response> {
  const requestId = newRequestId();
  if (!secret) return fail('not_found', requestId);
  if (req.method !== 'POST') return fail('method_not_allowed', requestId);
  if (!sameSecret(req.headers.get('X-Cron-Secret') ?? '', secret)) {
    return fail('unauthenticated', requestId);
  }
  const db = admin();
  const began = now();
  const timeLeft = () => now() - began < WORK_MS;
  let failed = false;
  /** Nothing can be written down: sending more would send it again later */
  let blind = false;
  const wrong = (what: string, error: { code: string }) => {
    logProblem(requestId, `${what} failed: ${error.code}`);
    failed = true;
  };
  // Written down after every batch: a run that is stopped must not make the next one send it all again
  const mark = async (done: {
    sent?: string[];
    dead?: string[];
    tickets?: { id: string; token: string }[];
    read?: string[];
  }) => {
    const { error } = await db.rpc('reminders_sent', {
      sent: done.sent ?? [],
      dead_tokens: done.dead ?? [],
      tickets: done.tickets ?? [],
      read_tickets: done.read ?? [],
    });
    if (error) {
      wrong('reminders_sent', error);
      blind = true;
    }
  };

  // How the last ones went
  const { data: waiting } = await db
    .from('push_tickets')
    .select('id, token')
    .lt('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
    .limit(1000);
  const tokens = new Map((waiting ?? []).map((t) => [t.id as string, t.token as string]));
  const receipts = await readReceipts([...tokens.keys()], fetcher).catch(
    () => new Map<string, string | null>(),
  );
  const gone: string[] = [];
  for (const [id, problem] of receipts) {
    if (problem === 'DeviceNotRegistered') gone.push(tokens.get(id)!);
    else if (problem) logProblem(requestId, `push receipt: ${problem}`);
  }
  // Also clears tickets that are too old
  await mark({ dead: gone, read: [...receipts.keys()] });

  let pushes = 0;
  let ok = 0;
  let expoUp = true;
  /** `about`: the reminder each push is for, if it is for one */
  const push = async (all: Push[], about: string[]) => {
    for (let i = 0; i < all.length && expoUp && !blind && timeLeft(); i += PUSH_BATCH) {
      const batch = all.slice(i, i + PUSH_BATCH);
      const results = await sendPushes(batch, fetcher);
      const tickets: { id: string; token: string }[] = [];
      const dead: string[] = [];
      const sent = new Set<string>();
      results.forEach((r, n) => {
        const token = batch[n]!.to;
        if (r.ticket) tickets.push({ id: r.ticket, token });
        if (r.dead) dead.push(token);
        // Sent when any of the person's phones took it
        const reminder = about[i + n];
        if (r.ok && reminder) sent.add(reminder);
        if (r.ok) ok++;
      });
      pushes += batch.length;
      expoUp = results.some((r) => r.answered);
      if (expoUp) await mark({ sent: [...sent], dead, tickets });
    }
  };

  // Each claim gives a part of what is waiting, and nothing it gave before
  while (expoUp && !blind && timeLeft()) {
    const { data, error } = await db.rpc('claim_due_reminders');
    if (error) wrong('claim_due_reminders', error);
    const due = (data ?? []) as DueReminder[];
    if (!due.length) break;
    await push(
      due.map((r) => {
        const { title, body, url } = reminderText(r);
        return {
          to: r.token,
          title,
          body,
          data: { url, table: r.source, id: r.source_id },
          categoryId: r.source === 'renewals' ? 'renewal' : 'coverage',
        };
      }),
      due.map((r) => r.reminder),
    );
  }
  // Not claimed while Expo is down: they are said once, and would be lost
  while (expoUp && !blind && timeLeft()) {
    const { data, error } = await db.rpc('claim_new_bills');
    if (error) wrong('claim_new_bills', error);
    const bills = (data ?? []) as NewBills[];
    if (!bills.length) break;
    await push(
      bills.map((b) => ({
        to: b.token,
        title: b.bills > 1 ? say(b.lang, 'newBills', { count: b.bills }) : say(b.lang, 'newBill'),
        body: b.title
          ? say(b.lang, 'newBillBody', { title: b.title })
          : say(b.lang, 'newBillNoTitle'),
        data: { url: '/forwarded' },
      })),
      [],
    );
  }

  let onWhatsApp = 0;
  let metaUp = true;
  while (whatsapp && metaUp && !blind && timeLeft()) {
    const { data, error } = await db.rpc('claim_due_whatsapp');
    if (error) wrong('claim_due_whatsapp', error);
    const due = (data ?? []) as WhatsAppReminder[];
    if (!due.length) break;
    for (let i = 0; i < due.length && metaUp && !blind && timeLeft(); i += WHATSAPP_AT_ONCE) {
      const batch = due.slice(i, i + WHATSAPP_AT_ONCE);
      const how = await Promise.all(
        batch.map((r) =>
          sendReminder(
            whatsapp,
            r,
            {
              what: reminderText({ ...r, token: '' }).title,
              date: dateText(r.due_on, r.lang),
              lang: r.lang,
              open: r.item_id ? `item=${r.item_id}` : 'view=app',
            },
            fetcher as Parameters<typeof sendReminder>[3],
          ),
        ),
      );
      onWhatsApp += how.filter((h) => h === 'sent').length;
      const done = batch.filter((_, n) => how[n] !== 'retry').map((r) => r.reminder);
      metaUp = done.length > 0;
      if (metaUp) await mark({ sent: done });
    }
  }
  return failed
    ? fail('internal', requestId)
    : json({ pushes, ok, whatsapp: onWhatsApp }, requestId);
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
