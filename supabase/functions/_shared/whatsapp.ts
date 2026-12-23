// Meta's WhatsApp Cloud API: settings, what its webhook sends, and the two calls we make (reply,
// fetch a file). Docs: developers.facebook.com/documentation/business-messaging/whatsapp
import { logProblem } from './log.ts';

export interface WhatsAppConfig {
  /** Signs every webhook (App settings > Basic > App secret) */
  appSecret: string;
  /** Made up by us, typed into Meta's webhook settings */
  verifyToken: string;
  /** System user token that can read media and send messages */
  token: string;
  phoneNumberId: string;
  /** Sambhal's WhatsApp number, digits with country code, for wa.me links */
  number: string;
}

/** Null until the Meta account exists: the app then hides everything about WhatsApp */
export function whatsappConfig(): WhatsAppConfig | null {
  const env = (name: string) => Deno.env.get(`WHATSAPP_${name}`)?.trim() ?? '';
  const config = {
    appSecret: env('APP_SECRET'),
    verifyToken: env('VERIFY_TOKEN'),
    token: env('TOKEN'),
    phoneNumberId: env('PHONE_NUMBER_ID'),
    number: env('NUMBER').replace(/\D/g, ''),
  };
  return Object.values(config).every(Boolean) ? config : null;
}

/**
 * Reminders on WhatsApp start the conversation, so Meta wants an approved template and charges for each.
 * Null until WHATSAPP_REMINDER_TEMPLATE names it. The template, in English (en) and Hindi (hi), category
 * Utility:
 *   body   "Sambhal reminder: {{1}}. Date: {{2}}. It is in your Sambhal app too."
 *   button "Open item", website https://<site>/app?{{1}}
 *   button "Stop reminders", quick reply
 */
export function whatsappRemindersOn(): { config: WhatsAppConfig; template: string } | null {
  const config = whatsappConfig();
  const template = Deno.env.get('WHATSAPP_REMINDER_TEMPLATE')?.trim();
  return config && template ? { config, template } : null;
}

export interface CodeConfig {
  token: string;
  phoneNumberId: string;
  template: string;
}

/**
 * Log-in codes. Needs less than whatsappConfig, so it works before the webhook is set up. Null until
 * WHATSAPP_CODE_TEMPLATE names the template: category Authentication, "Copy code" button, in English (en) and
 * Hindi (hi). Meta writes its words.
 */
export function codeConfig(): CodeConfig | null {
  const env = (name: string) => Deno.env.get(`WHATSAPP_${name}`)?.trim() ?? '';
  const config = {
    token: env('TOKEN'),
    phoneNumberId: env('PHONE_NUMBER_ID'),
    template: env('CODE_TEMPLATE'),
  };
  return Object.values(config).every(Boolean) ? config : null;
}

const GRAPH = 'https://graph.facebook.com/v27.0';
const TIMEOUT_MS = 10_000;
const FILE_TIMEOUT_MS = 60_000;

/** Files the app can keep (documents.mime_type) */
export const BILL_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
/** documents.bytes */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** `X-Hub-Signature-256: sha256=<hex>` over the exact bytes received. crypto.subtle.verify compares in constant time. */
export async function signatureValid(
  body: Uint8Array<ArrayBuffer>,
  header: string | null,
  appSecret: string,
): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/i.exec(header ?? '')?.[1];
  if (!hex) return false;
  const signature = Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify('HMAC', key, signature, body);
}

interface Media {
  id?: string;
  mime_type?: string;
  caption?: string;
  filename?: string;
}
export interface WaMessage {
  id?: string;
  /** Phone number; missing for some people with a username */
  from?: string;
  /** Business-scoped user id: always there */
  from_user_id?: string;
  group_id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: Media;
  document?: Media;
  /** A tap on a template's quick reply */
  button?: { payload?: string; text?: string };
}

/** What the "Stop reminders" button sends back */
export const STOP_PAYLOAD = 'STOP_REMINDERS';

/** What whatsapp_receive (SQL) takes */
export interface Incoming {
  wamid: string;
  wa_user_id: string;
  phone: string | null;
  received_at: string;
  kind: 'link' | 'unlink' | 'stop' | 'bill' | 'chat' | 'unsupported';
  code?: string;
  title?: string | null;
  body?: string | null;
  file_name?: string | null;
  mime_type?: string;
  media_id?: string;
}

// Cuts by character, not UTF-16 unit, so an emoji is never split (Postgres refuses half of one)
const cut = (s: string | undefined, max: number) => {
  const clean = s?.replaceAll('\u0000', '').trim();
  return clean ? [...clean].slice(0, max).join('') : null;
};
const firstLine = (s: string | null) =>
  cut(
    s?.split('\n').find((l) => l.trim()),
    120,
  );

/** An order message has an amount, date or order number and some length; "hi" and "thanks" don't */
export const looksLikeBill = (text: string) => text.length >= 25 && /\d/.test(text);

/** One webhook message as ours, or null for things that need no answer (reactions, system notes, groups) */
export function readMessage(m: WaMessage): Incoming | null {
  const sender = m.from_user_id ?? m.from;
  if (!m.id || !sender || m.group_id) return null;
  const seconds = Number(m.timestamp);
  const base = {
    wamid: m.id,
    wa_user_id: sender,
    phone: /^\d{6,15}$/.test(m.from ?? '') ? m.from! : null,
    received_at: new Date(seconds > 0 ? seconds * 1000 : Date.now()).toISOString(),
  };
  switch (m.type) {
    case 'text': {
      const body = cut(m.text?.body, 4000);
      if (!body) return null;
      const code = /^link[\s:]+([a-z0-9]{6})$/i.exec(body)?.[1];
      if (code) return { ...base, kind: 'link', code: code.toUpperCase() };
      if (/^unlink$/i.test(body)) return { ...base, kind: 'unlink' };
      if (/^(stop|बंद|बंद करें)[.!।]?$/i.test(body)) return { ...base, kind: 'stop' };
      if (!looksLikeBill(body)) return { ...base, kind: 'chat' };
      return { ...base, kind: 'bill', title: firstLine(body), body };
    }
    case 'image':
    case 'document': {
      const media = m[m.type];
      const mime = media?.mime_type?.split(';')[0]!.trim().toLowerCase() ?? '';
      if (!media?.id || !BILL_MIMES.includes(mime)) return { ...base, kind: 'unsupported' };
      const body = cut(media.caption, 4000);
      const file_name = cut(media.filename, 200);
      return {
        ...base,
        kind: 'bill',
        title: firstLine(body) ?? cut(file_name ?? undefined, 120),
        body,
        file_name,
        mime_type: mime,
        media_id: media.id,
      };
    }
    case 'button':
      return m.button?.payload === STOP_PAYLOAD ? { ...base, kind: 'stop' } : null;
    case 'audio':
    case 'video':
    case 'sticker':
    case 'location':
    case 'contacts':
      return { ...base, kind: 'unsupported' };
    default:
      return null;
  }
}

// Replies --------------------------------------------------------------------------------------------

export interface Outcome {
  outcome: string;
  language?: 'en' | 'hi' | null;
  email?: string | null;
}

/** 'amit.k@gmail.com' -> 'am•••@gmail.com': enough for the owner to spot a link to the wrong account */
export const maskEmail = (email: string) => email.replace(/^(.{1,2})[^@]*/, '$1•••');

type Line = { en: string; hi: string };
const REPLIES: Record<string, Line> = {
  linked: {
    en: 'Linked{to}. Send or forward any bill here: a photo, a PDF or an order message. To stop, send UNLINK.',
    hi: 'जुड़ गया{to}। कोई भी बिल यहाँ भेजें: फ़ोटो, PDF या ऑर्डर का मैसेज। बंद करने के लिए UNLINK भेजें।',
  },
  unlinked: {
    en: 'Unlinked. Bills sent here will no longer be saved to Sambhal.',
    hi: 'लिंक हटा दिया गया। अब यहाँ भेजे बिल संभाल में सेव नहीं होंगे।',
  },
  reminders_off: {
    en: 'Done. No more reminders here. They still come on your phone. Turn these on again in Sambhal: Settings, Reminders.',
    hi: 'हो गया। अब यहाँ रिमाइंडर नहीं आएँगे। फ़ोन पर वे आते रहेंगे। इन्हें फिर चालू करने के लिए संभाल में सेटिंग्स, रिमाइंडर खोलें।',
  },
  bad_code: {
    en: 'This code has expired or was already used. Open Sambhal, tap Add, then Connect WhatsApp to get a new one.',
    hi: 'यह कोड पुराना हो गया है या इस्तेमाल हो चुका है। नए कोड के लिए संभाल खोलें, जोड़ें दबाएँ, फिर WhatsApp जोड़ें।',
  },
  linked_elsewhere: {
    en: 'This WhatsApp is linked to another Sambhal account. Send UNLINK here first, then connect again from the app.',
    hi: 'यह WhatsApp किसी और संभाल खाते से जुड़ा है। पहले यहाँ UNLINK भेजें, फिर ऐप से दोबारा जोड़ें।',
  },
  not_linked: {
    en: 'This WhatsApp isn’t linked to Sambhal yet, so nothing was saved. Open Sambhal, tap Add, then Connect WhatsApp.',
    hi: 'यह WhatsApp अभी संभाल से नहीं जुड़ा है, इसलिए कुछ सेव नहीं हुआ। संभाल खोलें, जोड़ें दबाएँ, फिर WhatsApp जोड़ें।',
  },
  consent_off: {
    en: 'Bill forwarding is off, so this wasn’t saved. Turn it on in Sambhal: Settings, Privacy and consents.',
    hi: 'बिल फ़ॉरवर्डिंग बंद है, इसलिए यह सेव नहीं हुआ। इसे संभाल में चालू करें: सेटिंग्स, गोपनीयता और सहमति।',
  },
  quota: {
    en: 'You’ve used this month’s free forwarded bills, so this wasn’t saved. You can still scan or upload it in Sambhal.',
    hi: 'इस महीने के फ़्री फ़ॉरवर्ड बिल पूरे हो गए, इसलिए यह सेव नहीं हुआ। आप इसे संभाल में स्कैन या अपलोड कर सकते हैं।',
  },
  unsupported: {
    en: 'Please send a photo or PDF of the bill. I can’t read other kinds of files.',
    hi: 'कृपया बिल की फ़ोटो या PDF भेजें। दूसरी तरह की फ़ाइलें नहीं पढ़ी जा सकतीं।',
  },
  chat: {
    en: 'Send or forward a bill here: a photo, a PDF or an order message. It will wait in Sambhal for you to review.',
    hi: 'यहाँ कोई बिल भेजें: फ़ोटो, PDF या ऑर्डर का मैसेज। वह संभाल में आपकी जाँच के लिए मिलेगा।',
  },
  saved: {
    en: 'Got it{title}. Open Sambhal to review and save it.',
    hi: 'मिल गया{title}। जाँचकर सेव करने के लिए संभाल खोलें।',
  },
};

/** The reply for an outcome, or null for none. People we don't know get both languages. */
export function replyFor(o: Outcome, title?: string | null): string | null {
  const line = REPLIES[o.outcome];
  if (!line) return null;
  const fill = (text: string, lang: 'en' | 'hi') =>
    text
      .replace('{title}', () => (title ? `: ${title}` : ''))
      .replace('{to}', () => {
        if (!o.email) return '';
        const email = maskEmail(o.email);
        return lang === 'en' ? ` to the Sambhal account ${email}` : `: संभाल खाता ${email}`;
      });
  if (o.language) return fill(line[o.language], o.language);
  return `${fill(line.en, 'en')}\n\n${fill(line.hi, 'hi')}`;
}

// Calls to Meta --------------------------------------------------------------------------------------

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Replies under the user's message. Free within 24 hours of it. */
export async function sendReply(
  config: WhatsAppConfig,
  to: Pick<Incoming, 'wamid' | 'wa_user_id' | 'phone'>,
  body: string,
  fetcher: Fetch = fetch,
): Promise<void> {
  const res = await fetcher(`${GRAPH}/${config.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      ...(to.phone ? { to: to.phone } : { recipient: to.wa_user_id }),
      context: { message_id: to.wamid },
      type: 'text',
      text: { body, preview_url: false },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await res.body?.cancel();
  if (!res.ok) throw new Error(`WhatsApp reply refused: ${res.status}`);
}

// Meta refuses line breaks, tabs and long gaps in a template's words
const inline = (s: string, max: number) =>
  [...s.replace(/\s+/g, ' ').trim()].slice(0, max).join('') || '-';

/** One reminder. 'refused': it will never go (blocked, not on WhatsApp); 'retry': try again later. */
export async function sendReminder(
  { config, template }: { config: WhatsAppConfig; template: string },
  to: { phone: string | null; wa_user_id: string },
  r: { what: string; date: string; lang: 'en' | 'hi'; open: string },
  fetcher: Fetch = fetch,
): Promise<'sent' | 'retry' | 'refused'> {
  const words = (text: string) => ({ type: 'text', text });
  try {
    const res = await fetcher(`${GRAPH}/${config.phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...(to.phone ? { to: to.phone } : { recipient: to.wa_user_id }),
        type: 'template',
        template: {
          name: template,
          language: { code: r.lang },
          components: [
            { type: 'body', parameters: [words(inline(r.what, 200)), words(inline(r.date, 40))] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [words(r.open)] },
            {
              type: 'button',
              sub_type: 'quick_reply',
              index: '1',
              parameters: [{ type: 'payload', payload: STOP_PAYLOAD }],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) {
      await res.body?.cancel();
      return 'sent';
    }
    const code = ((await res.json().catch(() => null)) as { error?: { code?: number } } | null)
      ?.error?.code;
    logProblem('', `WhatsApp reminder refused: ${res.status} ${code ?? ''}`);
    // 131026: can't be delivered; 131047, 131050: the person doesn't want these
    return [131026, 131047, 131050].includes(code ?? 0) ? 'refused' : 'retry';
  } catch {
    return 'retry';
  }
}

/** Sends a log-in code. Null when WhatsApp took it, else what went wrong, for the log. */
export async function sendCode(
  config: CodeConfig,
  to: { phone: string; code: string; lang: 'en' | 'hi' },
  fetcher: Fetch = fetch,
): Promise<string | null> {
  const parameters = [{ type: 'text', text: to.code }];
  try {
    const res = await fetcher(`${GRAPH}/${config.phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to.phone,
        type: 'template',
        template: {
          name: config.template,
          language: { code: to.lang },
          components: [
            { type: 'body', parameters },
            // The "Copy code" button is a "url" one to the API
            { type: 'button', sub_type: 'url', index: '0', parameters },
          ],
        },
      }),
      // The auth server gives up after 5 seconds
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      await res.body?.cancel();
      return null;
    }
    const body = (await res.json().catch(() => null)) as { error?: { code?: number } } | null;
    return `${res.status} ${body?.error?.code ?? ''}`.trim();
  } catch (e) {
    return e instanceof Error ? e.name : 'unknown';
  }
}

/** A received file's bytes; 'gone' after Meta's 7 days */
export async function fetchMedia(
  config: WhatsAppConfig,
  mediaId: string,
  fetcher: Fetch = fetch,
): Promise<Response | 'gone' | 'too_large'> {
  const headers = { Authorization: `Bearer ${config.token}` };
  const meta = await fetcher(
    `${GRAPH}/${encodeURIComponent(mediaId)}?phone_number_id=${config.phoneNumberId}`,
    { headers, signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (!meta.ok) {
    await meta.body?.cancel();
    // Graph answers 400 (code 100) for an id that no longer exists
    if (meta.status === 400 || meta.status === 404) return 'gone';
    throw new Error(`WhatsApp media lookup failed: ${meta.status}`);
  }
  const info = (await meta.json()) as { url?: string; file_size?: number | string };
  if (Number(info.file_size) > MAX_FILE_BYTES) return 'too_large';
  if (!info.url?.startsWith('https://')) throw new Error('WhatsApp media has no address');
  // The time covers the whole file, which is passed on as it arrives
  const file = await fetcher(info.url, { headers, signal: AbortSignal.timeout(FILE_TIMEOUT_MS) });
  if (file.ok && file.body) return file;
  await file.body?.cancel();
  if (file.status === 404) return 'gone';
  throw new Error(`WhatsApp media download failed: ${file.status}`);
}
