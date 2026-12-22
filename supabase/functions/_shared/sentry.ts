// Error reports to Sentry without its SDK, for the Edge Functions and the email Worker (the app and the
// website use the SDK). No imports: supabase/functions/_shared/sentry.ts is a copy of this file, because
// Supabase only deploys what is inside its own folder; sentry.test.ts checks that they are the same.

/**
 * Takes out of an error's words what could be about a person: addresses with their keys, emails,
 * phone and account numbers, tokens, and quoted values. Drizzle puts a query's values after "params:".
 */
export function scrub(text: string): string {
  return text
    .replace(/\bparams:[\s\S]*$/i, 'params: …')
    .replace(/\b(?:https?|file|content|blob|data):\S+/gi, '[address]')
    .replace(/[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g, '[email]')
    .replace(/"[^"]*"/g, '"…"')
    .replace(/\+?\d[\d\s-]{6,}\d/g, '[number]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[token]')
    .slice(0, 300);
}

export interface Problem {
  /** Which function or worker */
  where: string;
  /** What failed, in our own words */
  what: string;
  requestId?: string;
  environment?: string;
  release?: string;
}

/** `https://<key>@<host>/<project>`, or null when it isn't one */
export function readDsn(dsn: string | undefined): { url: string; key: string } | null {
  const m = /^https:\/\/([0-9a-z]+)@([^/\s]+)\/(\d+)$/i.exec(dsn?.trim() ?? '');
  return m ? { key: m[1]!, url: `https://${m[2]}/api/${m[3]}/envelope/` } : null;
}

/** Sends one report. Never throws: a broken monitor must not break what it watches. */
export async function sendProblem(
  dsn: string | undefined,
  p: Problem,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const to = readDsn(dsn);
  if (!to) return false;
  const id = crypto.randomUUID().replaceAll('-', '');
  const what = scrub(p.what);
  const event = {
    event_id: id,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    logger: p.where,
    environment: p.environment ?? 'production',
    ...(p.release ? { release: p.release } : {}),
    message: { formatted: `${p.where}: ${what}` },
    // The same failure in the same place is one issue, however many times it happens
    fingerprint: [p.where, what],
    tags: { where: p.where, ...(p.requestId ? { request_id: p.requestId } : {}) },
  };
  const body = [{ event_id: id, sent_at: new Date().toISOString() }, { type: 'event' }, event]
    .map((part) => JSON.stringify(part))
    .join('\n');
  try {
    const res = await fetcher(to.url, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=sambhal/1, sentry_key=${to.key}`,
      },
      signal: AbortSignal.timeout(3000),
    });
    await res.body?.cancel();
    return res.ok;
  } catch {
    return false;
  }
}
