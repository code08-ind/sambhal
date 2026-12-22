// Bills forwarded by email (FR-CAP-6; docs/03_API_DESIGN.md section 10.2). Cloudflare hands over each
// email for the forwarding domain. Its files go to R2, then the webhook decides whose it is. Unless
// the answer is "saved", the files are deleted again and the sender's mail server is told why.
// Never log addresses, subjects or text.
import { scrub, sendProblem } from '@sambhal/shared/sentry';
import PostalMime from 'postal-mime';
import { billFiles, billText, billTitle, senderIsReal } from './read';
import { sign, signed } from './sign';

export interface Env {
  FILES: R2Bucket;
  WEBHOOK_URL: string;
  INBOUND_SECRET: string;
  /** Where failures are reported; nowhere when empty */
  SENTRY_DSN?: string;
}

type Outcome = 'saved' | 'repeat' | 'refused' | 'consent_off' | 'quota' | 'empty';

/** Sent back in the sender's "not delivered" mail */
const REFUSALS: Partial<Record<Outcome, string>> = {
  refused: 'Address not available. Forward bills from the email you use in Sambhal.',
  consent_off:
    'Bill forwarding is off. Turn it on in Sambhal: Settings, Privacy and consents, Bill forwarding.',
  quota: 'This month’s forwarded bills in Sambhal are used up.',
  empty: 'No bill found. Attach a PDF or photo, or forward the order email.',
};

const now = () => String(Math.floor(Date.now() / 1000));

export async function receive(
  message: ForwardableEmailMessage,
  env: Env,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const refuse = (outcome: Outcome) => message.setReject(REFUSALS[outcome] ?? REFUSALS.refused!);
  const email = await PostalMime.parse(message.raw);
  if (!senderIsReal(email, message.from)) return refuse('refused');

  const files = billFiles(email);
  const body = billText(email, files.length > 0);
  if (!files.length && !body) return refuse('empty');

  // A new folder each time: a repeat can never overwrite or delete the first delivery's files
  const folder = `inbound/${crypto.randomUUID()}`;
  const kept = files.map((f, i) => ({ ...f, key: `${folder}/${i}.${f.ext}` }));
  const drop = () => (kept.length ? env.FILES.delete(kept.map((f) => f.key)) : undefined);
  let outcome: Outcome;
  let asked = false;
  try {
    for (const f of kept) {
      await env.FILES.put(f.key, f.data, { httpMetadata: { contentType: f.mime } });
    }
    const payload = JSON.stringify({
      to: message.to,
      from: email.from!.address,
      message_id: (email.messageId || folder).slice(0, 998),
      title: billTitle(email.subject),
      body,
      received_at: new Date().toISOString(),
      files: kept.map((f) => ({ file_key: f.key, file_name: f.name, mime_type: f.mime })),
    });
    const timestamp = now();
    asked = true;
    const res = await fetcher(env.WEBHOOK_URL, {
      method: 'POST',
      body: payload,
      headers: {
        'Content-Type': 'application/json',
        'X-Sambhal-Timestamp': timestamp,
        'X-Sambhal-Signature': await sign(env.INBOUND_SECRET, timestamp, payload),
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`webhook answered ${res.status}`);
    outcome = ((await res.json()) as { outcome: Outcome }).outcome;
  } catch (e) {
    // Once asked, the bill may be saved even though no answer came: then the files must stay. The next
    // try gets "repeat" and drops only its own. Ones nobody needs go with the bucket's 90-day rule.
    if (!asked) await drop();
    throw e; // not delivered: the sender's mail server tries again
  }
  if (outcome === 'saved') return;
  await drop();
  if (outcome !== 'repeat') refuse(outcome);
}

/** GET /files/<key>, for the forwarded-file function only */
export async function serveFile(req: Request, env: Env): Promise<Response> {
  const path = new URL(req.url).pathname;
  const key = /^\/files\/(inbound\/[0-9a-f-]{36}\/\d+\.(?:pdf|jpg|png|webp))$/.exec(path)?.[1];
  if (req.method !== 'GET' || !key) return new Response(null, { status: 404 });
  if (!(await signed(req.headers, env.INBOUND_SECRET, `GET ${path}`))) {
    return new Response(null, { status: 401 });
  }
  const file = await env.FILES.get(key);
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.body, {
    headers: {
      'Content-Type': file.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
    },
  });
}

/** Writes down a failure and reports it; then it goes on as before (a failed email is sent again) */
export async function watched<T>(
  env: Env,
  ctx: Pick<ExecutionContext, 'waitUntil'>,
  what: string,
  work: () => Promise<T>,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  try {
    return await work();
  } catch (e) {
    const kind = e instanceof Error ? `${e.name}: ${e.message}` : 'unknown';
    console.error(JSON.stringify({ level: 'error', what, kind: scrub(kind) }));
    ctx.waitUntil(
      sendProblem(env.SENTRY_DSN, { where: 'email-inbound', what: `${what}: ${kind}` }, fetcher),
    );
    throw e;
  }
}

export default {
  email: (message, env, ctx) => watched(env, ctx, 'email', () => receive(message, env)),
  fetch: (req, env, ctx) => watched(env, ctx, 'file', () => serveFile(req, env)),
} satisfies ExportedHandler<Env>;
