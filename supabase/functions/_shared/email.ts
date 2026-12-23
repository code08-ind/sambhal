// Emails Sambhal sends by itself (the monthly summary, and feedback to the team). Log-in codes go out through Supabase's own
// settings. Resend (resend.com/docs/api-reference/emails), in one place so it can change.
import { logProblem } from './log.ts';

export interface EmailConfig {
  key: string;
  /** "Sambhal <hello@...>", on a domain the sender has checked */
  from: string;
  /** The website, for links in the email */
  siteUrl: string;
}

/** Null until there is a sender: the app then hides the monthly summary */
export function emailConfig(): EmailConfig | null {
  const key = Deno.env.get('EMAIL_API_KEY')?.trim();
  const from = Deno.env.get('EMAIL_FROM')?.trim();
  const siteUrl = Deno.env.get('SITE_URL')?.trim().replace(/\/+$/, '');
  return key && from && siteUrl ? { key, from, siteUrl } : null;
}

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Sending the same one twice with the same key sends it once */
  once: string;
  /** Takes a POST from the mail app's own "Unsubscribe" button (RFC 8058) */
  stopUrl?: string;
  /** Who a reply goes to, when not the sender */
  replyTo?: string;
}

/** 'retry': try again later; 'refused': this one will never go */
export async function sendEmail(
  config: EmailConfig,
  e: Email,
  fetcher: typeof fetch = fetch,
): Promise<'sent' | 'retry' | 'refused'> {
  try {
    const res = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': e.once,
      },
      body: JSON.stringify({
        from: config.from,
        to: [e.to],
        subject: e.subject,
        html: e.html,
        text: e.text,
        reply_to: e.replyTo,
        headers: e.stopUrl
          ? {
              'List-Unsubscribe': `<${e.stopUrl}>`,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            }
          : undefined,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    await res.body?.cancel();
    if (res.ok) return 'sent';
    logProblem('', `email refused: ${res.status}`);
    // A bad address is final. A wrong key (401, 403), too many (429) or an outage is not the person's.
    return res.status === 422 ? 'refused' : 'retry';
  } catch {
    return 'retry';
  }
}
