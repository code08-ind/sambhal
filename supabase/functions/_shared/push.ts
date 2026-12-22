// Expo's push service (docs.expo.dev/push-notifications/sending-notifications).
import { logProblem } from './log.ts';
const API = 'https://exp.host/--/api/v2/push';
const BATCH = 100;
const RECEIPTS = 1000;

export interface Push {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  categoryId?: string;
}
export interface PushResult {
  ok: boolean;
  /** Expo answered, whatever it said; false when it couldn't be reached */
  answered: boolean;
  /** To ask for the receipt with, later */
  ticket?: string;
  /** Expo no longer knows this phone */
  dead?: boolean;
}

async function call(path: string, body: unknown, fetcher: typeof fetch): Promise<unknown> {
  const token = Deno.env.get('EXPO_ACCESS_TOKEN')?.trim();
  const res = await fetcher(`${API}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`push service answered ${res.status}`);
  }
  return ((await res.json()) as { data?: unknown }).data;
}

interface Ticket {
  status: string;
  id?: string;
  details?: { error?: string };
}

/** One result for each push, in order. A batch that couldn't be sent counts as not sent. */
export async function sendPushes(
  pushes: Push[],
  fetcher: typeof fetch = fetch,
): Promise<PushResult[]> {
  const out: PushResult[] = [];
  for (let i = 0; i < pushes.length; i += BATCH) {
    const batch = pushes.slice(i, i + BATCH);
    let tickets: Ticket[] = [];
    let answered = false;
    try {
      const messages = batch.map((p) => ({ ...p, channelId: 'reminders', priority: 'high' }));
      const data = await call('send', messages, fetcher);
      if (Array.isArray(data)) {
        tickets = data;
        answered = true;
      }
    } catch (e) {
      logProblem('', e instanceof Error ? e.message : 'push failed');
    }
    batch.forEach((_, n) => {
      const t = tickets[n];
      out.push({
        ok: t?.status === 'ok',
        answered,
        ticket: t?.id,
        dead: t?.details?.error === 'DeviceNotRegistered',
      });
    });
  }
  return out;
}

/** Receipts for earlier pushes: ticket id -> what went wrong, or null. Ones not ready are left out. */
export async function readReceipts(
  ids: string[],
  fetcher: typeof fetch = fetch,
): Promise<Map<string, string | null>> {
  if (!ids.length) return new Map();
  const data = (await call('getReceipts', { ids: ids.slice(0, RECEIPTS) }, fetcher)) as
    Record<string, Ticket> | undefined;
  return new Map(
    Object.entries(data ?? {}).map(([id, r]) => [
      id,
      r.status === 'ok' ? null : (r.details?.error ?? 'unknown'),
    ]),
  );
}
