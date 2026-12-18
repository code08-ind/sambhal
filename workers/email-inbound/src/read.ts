// What a forwarded email says: who really sent it, its text, and which attachments are bills.
import type { Attachment, Email } from 'postal-mime';

const EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_FILES = 5;
/** documents.bytes in the database */
const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** Smaller pictures are logos and tracking dots */
const MIN_IMAGE_BYTES = 15 * 1024;
const MIN_INLINE_IMAGE_BYTES = 50 * 1024;

const domainOf = (address: string) => address.slice(address.lastIndexOf('@') + 1).toLowerCase();

/**
 * Is the From address real? Cloudflare checks SPF, DKIM and DMARC and puts its findings in the first
 * Authentication-Results header; later ones may have been written by the sender. DMARC ties the check
 * to the From address. A domain without DMARC needs an SPF pass for that same domain.
 */
export function senderIsReal(email: Email, envelopeFrom: string): boolean {
  const from = email.from?.address;
  if (!from) return false;
  const first = email.headers.find((h) => h.key === 'authentication-results')?.value ?? '';
  // Comments, in brackets, can hold anything the sender chose
  const [server, ...results] = first.replace(/\([^()]*\)/g, ' ').split(';');
  if (server?.trim().split(/\s+/)[0]?.toLowerCase() !== 'mx.cloudflare.net') return false;
  const said = (method: string) =>
    results
      .map((r) => new RegExp(`^\\s*${method}\\s*=\\s*([a-z]+)`, 'i').exec(r)?.[1]?.toLowerCase())
      .filter((r) => r !== undefined);
  const dmarc = said('dmarc');
  if (dmarc.length) {
    if (dmarc.every((r) => r === 'pass')) return true;
    if (!dmarc.every((r) => r === 'none')) return false;
  }
  return said('spf').includes('pass') && domainOf(envelopeFrom) === domainOf(from);
}

export interface BillFile {
  name: string | null;
  mime: string;
  ext: string;
  data: ArrayBuffer | Uint8Array;
}

const cut = (s: string, max: number) =>
  [...s.replaceAll('\u0000', '').trim()].slice(0, max).join('');

function asBytes(a: Attachment): ArrayBuffer | Uint8Array {
  return typeof a.content === 'string' ? new TextEncoder().encode(a.content) : a.content;
}

/** PDFs and photos worth keeping. Pictures that are part of the email's design are left out. */
export function billFiles(email: Email): BillFile[] {
  const all = email.attachments
    .map((a) => {
      const name = a.filename ? cut(a.filename, 200) || null : null;
      // Some shops send PDFs as a plain "file"
      const mime =
        a.mimeType === 'application/octet-stream' && /\.pdf$/i.test(name ?? '')
          ? 'application/pdf'
          : a.mimeType.toLowerCase().replace('image/jpg', 'image/jpeg');
      const data = asBytes(a);
      const inline = a.disposition === 'inline' || a.related === true;
      return { name, mime, ext: EXT[mime], data, inline, size: data.byteLength };
    })
    .filter((f) => f.ext && f.size > 0 && f.size <= MAX_FILE_BYTES);
  const hasPdf = all.some((f) => f.mime === 'application/pdf');
  return all
    .filter(
      (f) =>
        f.mime === 'application/pdf' ||
        // Mail apps also put a photo someone attached inside the text, so big ones count
        (f.inline ? !hasPdf && f.size >= MIN_INLINE_IMAGE_BYTES : f.size >= MIN_IMAGE_BYTES),
    )
    .slice(0, MAX_FILES)
    .map(({ name, mime, ext, data }) => ({ name, mime, ext: ext!, data }));
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#8377': '₹',
  '#x20b9': '₹',
};

/** Good enough to find a shop, a date and a total; never shown as HTML */
export const htmlToText = (html: string) =>
  html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/h[1-6]|\/li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(
      /&([a-z]+|#x?[0-9a-f]+);/gi,
      (all, name: string) => ENTITIES[name.toLowerCase()] ?? ' ',
    );

/** The email's words, or null. Without a file, only text that looks like a bill is kept. */
export function billText(email: Email, hasFiles: boolean): string | null {
  const raw = email.text?.trim() ? email.text : htmlToText(email.html ?? '');
  const tidy = raw
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
  const text = cut(tidy, 4000);
  if (!text) return null;
  // As for WhatsApp: an order has an amount, date or number and some length; "hi" doesn't
  return hasFiles || (text.length >= 25 && /\d/.test(text)) ? text : null;
}

/** "Fwd: Re: Your order" -> "Your order" */
export const billTitle = (subject: string | undefined) =>
  cut((subject ?? '').replace(/^(\s*(fwd?|re|fw)\s*:\s*)+/i, ''), 120) || null;
