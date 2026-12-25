// The email to whoever sent feedback and left an address: the ticket number, and what they wrote if the
// address is their account's own (feedback_to_copy says; the migration says why).
import { esc } from './digest.ts';
import type { Email } from './email.ts';

export interface Copy {
  id: string;
  message: string;
  reply_email: string;
  language: string | null;
  created_at: string;
  own: boolean;
}

/** The same as packages/shared/src/ticket.ts */
export const ticketNumber = (id: string) => `SB-${id.replace(/-/g, '').slice(-8).toUpperCase()}`;

const words = {
  en: {
    name: 'Sambhal',
    subject: (n: string) => `We got your message (${n})`,
    title: 'We got your message',
    number: 'Your ticket number',
    when: 'Received',
    wrote: 'What you wrote',
    next: 'If it is a complaint, we settle it within one month. To add something, write to us and give this number:',
    contact: 'Contact us',
    notYou: 'Didn’t write to us? Someone typed your address by mistake. You can ignore this email.',
  },
  hi: {
    name: 'संभाल',
    subject: (n: string) => `आपका संदेश मिल गया (${n})`,
    title: 'आपका संदेश मिल गया',
    number: 'आपका टिकट नंबर',
    when: 'कब मिला',
    wrote: 'आपने क्या लिखा',
    next: 'अगर यह शिकायत है, तो हम एक महीने में उसका हल करते हैं। कुछ और बताना हो, तो यह नंबर देकर हमें लिखें:',
    contact: 'संपर्क करें',
    notYou: 'आपने हमें नहीं लिखा? किसी ने गलती से आपका पता लिख दिया होगा। इस ईमेल को छोड़ दें।',
  },
};

export function copyEmail(f: Copy, siteUrl: string): Email {
  const hi = f.language === 'hi';
  const w = words[hi ? 'hi' : 'en'];
  const number = ticketNumber(f.id);
  const when = new Intl.DateTimeFormat(hi ? 'hi-IN-u-nu-latn' : 'en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(f.created_at));
  const contact = `${siteUrl}${hi ? '/hi' : ''}/contact`;
  return {
    to: f.reply_email,
    subject: w.subject(number),
    once: `feedback-copy/${f.id}`,
    text: [
      w.title,
      `${w.number}: ${number}\n${w.when}: ${when}`,
      ...(f.own ? [`${w.wrote}:\n${f.message}`] : []),
      `${w.next}\n${contact}`,
      ...(f.own ? [] : [w.notYou]),
    ].join('\n\n'),
    html: `<!doctype html><html lang="${hi ? 'hi' : 'en'}"><body style="margin:0;padding:24px 12px;background:#F2F3F0;font-family:Arial,sans-serif;color:#111214">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;padding:24px">
<p style="margin:0 0 16px;font-size:14px;font-weight:bold;color:#1B7A43">${w.name}</p>
<h1 style="font-size:22px;margin:0 0 16px">${w.title}</h1>
<p style="margin:0;font-size:14px;color:#5B5F66">${w.number}</p>
<p style="margin:0 0 16px;font-size:20px;font-weight:bold">${number}</p>
<p style="margin:0 0 16px;font-size:14px;color:#5B5F66">${w.when}: ${esc(when)}</p>
${
  f.own
    ? `<p style="margin:0 0 4px;font-size:14px;color:#5B5F66">${w.wrote}</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5;white-space:pre-wrap;word-break:break-word">${esc(f.message)}</p>`
    : ''
}
<p style="margin:0;font-size:14px;line-height:1.5">${w.next} <a href="${esc(contact)}" style="color:#1B7A43">${w.contact}</a></p>
${f.own ? '' : `<p style="margin:16px 0 0;font-size:13px;color:#5B5F66">${w.notYou}</p>`}
</div></body></html>`,
  };
}
