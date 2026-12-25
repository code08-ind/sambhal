// The email to the team about new feedback (cron-feedback). In English: only the team reads it.
import { esc } from './digest.ts';
import type { Email } from './email.ts';
import { ticketNumber } from './feedbackCopy.ts';

export interface Feedback {
  id: string;
  user_id: string | null;
  kind: string;
  message: string;
  reply_email: string | null;
  app_version: string | null;
  platform: string | null;
  os_version: string | null;
  device_model: string | null;
  language: string | null;
  screenshot_key: string | null;
  created_at: string;
}

const kinds: Record<string, string> = { bug: 'Bug', issue: 'Something’s not right', idea: 'Idea' };
const when = (at: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(at));

function facts(f: Feedback): [string, string][] {
  return [
    ['Ticket', ticketNumber(f.id)],
    ['Sent from', f.user_id ? 'the app' : 'the website’s feedback page'],
    ['About', f.platform === 'web' ? 'the website' : 'the app'],
    ['App version', f.app_version ?? ''],
    ['Phone', [f.device_model, f.os_version].filter(Boolean).join(', ')],
    ['Language', f.language === 'hi' ? 'Hindi' : 'English'],
    ['When', when(f.created_at)],
    // Only written here, never as Reply-To: a reply from the team's own mailbox would show its address
    ['Their email', f.reply_email ?? 'not given'],
    ['Screenshot', f.screenshot_key ? 'yes, in the admin panel' : ''],
  ].filter(([, v]) => v) as [string, string][];
}

export function feedbackEmail(list: Feedback[], to: string, siteUrl: string): Email {
  const first = list[0]!;
  const line = first.message.replace(/\s+/g, ' ');
  const subject =
    list.length === 1
      ? `Sambhal feedback: ${kinds[first.kind] ?? first.kind} - ${line.length > 60 ? `${line.slice(0, 57)}...` : line}`
      : `Sambhal feedback: ${list.length} new messages`;
  const admin = `${siteUrl}/admin`;
  return {
    to,
    subject,
    once: `feedback/${first.id}/${list.length}`,
    text: [
      ...list.map((f) =>
        [kinds[f.kind] ?? f.kind, f.message, ...facts(f).map(([k, v]) => `${k}: ${v}`)].join('\n'),
      ),
      `All feedback: ${admin}`,
      'Don’t answer people from this mailbox: they would see its address.',
    ].join('\n\n---\n\n'),
    html: `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#F2F3F0;font-family:Arial,sans-serif;color:#111214">
<div style="max-width:560px;margin:0 auto">
<h1 style="font-size:22px;margin:0 0 16px">New feedback</h1>
${list
  .map(
    (f) => `<div style="background:#FFFFFF;border-radius:16px;padding:20px;margin:0 0 12px">
<p style="margin:0 0 8px;font-size:13px;font-weight:bold;color:#1B7A43">${esc(kinds[f.kind] ?? f.kind)}</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5;white-space:pre-wrap;word-break:break-word">${esc(f.message)}</p>
<table style="font-size:13px;line-height:1.6;border-collapse:collapse">${facts(f)
      .map(
        ([k, v]) =>
          `<tr><td style="color:#5B5F66;padding:0 16px 0 0;vertical-align:top;white-space:nowrap">${k}</td><td style="word-break:break-word">${esc(v)}</td></tr>`,
      )
      .join('')}</table></div>`,
  )
  .join('\n')}
<p style="font-size:14px"><a href="${esc(admin)}" style="color:#1B7A43">Open the admin panel</a> to add a note or mark it done.</p>
<p style="font-size:13px;color:#5B5F66">Don’t answer people from this mailbox: they would see its address.</p>
</div></body></html>`,
  };
}
