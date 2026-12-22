// Reading a bill's text (FR-CAP-4): store, purchase date, total and GSTIN, from what the phone's
// text recogniser returns. Rules only, no network. Each field says how sure it is, so Check details
// can mark weak guesses "Please check". Tuned for Indian bills: GST invoices, dd/mm dates,
// "Grand Total: Rs. 32,990.00", "₹" and Indian digit grouping.

export type Confidence = 'high' | 'low';
export interface Found<T> {
  value: T;
  confidence: Confidence;
}

export interface BillFields {
  store?: Found<string>;
  /** 'YYYY-MM-DD' */
  date?: Found<string>;
  /** Paise */
  total?: Found<number>;
  gstin?: Found<string>;
  brand?: Found<string>;
}

// Stores whose name on a bill is enough to know them (as people write them)
const STORES: readonly [RegExp, string][] = [
  [/\bcrom[aā]\b/i, 'Croma'],
  [/reliance\s*digital/i, 'Reliance Digital'],
  [/vijay\s*sales/i, 'Vijay Sales'],
  [/\bamazon\b/i, 'Amazon'],
  [/\bflipkart\b/i, 'Flipkart'],
  [/\bmyntra\b/i, 'Myntra'],
  [/\bnykaa\b/i, 'Nykaa'],
  [/tata\s*cliq/i, 'Tata CLiQ'],
  [/\bjiomart\b/i, 'JioMart'],
  [/\bdmart\b|avenue\s*supermarts/i, 'DMart'],
  [/big\s*bazaar/i, 'Big Bazaar'],
  [/\bpoorvika\b/i, 'Poorvika'],
  [/\bsangeetha\b/i, 'Sangeetha'],
  [/girias/i, 'Girias'],
  [/pai\s*international/i, 'Pai International'],
  [/\bmeesho\b/i, 'Meesho'],
  [/\bikea\b/i, 'IKEA'],
  [/decathlon/i, 'Decathlon'],
  [/apple\s*(store|india)/i, 'Apple'],
];

export const BRANDS = [
  'LG',
  'Samsung',
  'Sony',
  'Whirlpool',
  'Godrej',
  'Haier',
  'Panasonic',
  'Voltas',
  'Daikin',
  'Blue Star',
  'Hitachi',
  'Lloyd',
  'Carrier',
  'Bosch',
  'IFB',
  'Havells',
  'Bajaj',
  'Prestige',
  'Philips',
  'Crompton',
  'Usha',
  'Orient',
  'Kent',
  'Aquaguard',
  'Eureka Forbes',
  'Pureit',
  'Luminous',
  'Microtek',
  'Exide',
  'Apple',
  'OnePlus',
  'Xiaomi',
  'Redmi',
  'Realme',
  'Vivo',
  'Oppo',
  'Motorola',
  'Nokia',
  'HP',
  'Dell',
  'Lenovo',
  'Asus',
  'Acer',
  'boAt',
  'JBL',
  'Canon',
  'Nikon',
  'Hero',
  'Honda',
  'TVS',
  'Bajaj Auto',
  'Maruti Suzuki',
  'Hyundai',
  'Tata',
  'Mahindra',
  'Kia',
  'Toyota',
  'Ather',
  'Ola',
  'V-Guard',
  'Butterfly',
  'Morphy Richards',
  'Kenstar',
  'Symphony',
  'Atomberg',
  'Faber',
  'Elica',
  'Glen',
  'Pigeon',
  'Wonderchef',
  'Sujata',
  'Preethi',
  'Inalsa',
  'Racold',
  'AO Smith',
  'Sharp',
  'TCL',
  'Hisense',
  'Onida',
  'Videocon',
  'Thomson',
  'Micromax',
  'Google',
  'Titan',
  'Casio',
  'Noise',
  'Bose',
  'Sennheiser',
  'Epson',
  'Brother',
  'TP-Link',
  'Yamaha',
  'Suzuki',
  'Royal Enfield',
  'Skoda',
  'Volkswagen',
  'Renault',
  'Nissan',
  'Ford',
];

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // 31 Feb
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Every date in a line, in the order written. Day first, as Indian bills write them. */
export function datesIn(line: string): string[] {
  const out: string[] = [];
  const re =
    /\b(\d{1,2})[\s\-/.]+([a-z]{3,9})[\s\-/.,']+(\d{2,4})\b|\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/gi;
  for (const m of line.matchAll(re)) {
    let d: string | null = null;
    if (m[1]) {
      const month =
        MONTHS[m[2]!.slice(0, m[2]!.toLowerCase().startsWith('sept') ? 4 : 3).toLowerCase()];
      if (month) d = isoDate(Number(m[3]), month, Number(m[1]));
    } else if (m[4]) d = isoDate(Number(m[4]), Number(m[5]), Number(m[6]));
    else if (m[7]) d = isoDate(Number(m[9]), Number(m[8]), Number(m[7]));
    if (d) out.push(d);
  }
  return out;
}

/** Amounts in a line, in paise: "Rs. 32,990.00", "₹ 1,23,456", "32990.5" */
export function amountsIn(line: string): number[] {
  const out: number[] = [];
  for (const m of line.matchAll(
    /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/gi,
  )) {
    const whole = Number(m[1]!.replace(/,/g, ''));
    if (!Number.isFinite(whole)) continue;
    // 7 or more digits with no commas or paise is a phone, order or invoice number, not a price
    if (!m[2] && /^\d{7,}$/.test(m[1]!)) continue;
    out.push(whole * 100 + Number((m[2] ?? '').padEnd(2, '0')));
  }
  return out;
}

// GSTIN: 2-digit state, 10-char PAN, entity, 'Z', check character (mod-36 checksum)
const GSTIN_RE = /\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/g;
const CODE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function gstinValid(g: string): boolean {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = CODE.indexOf(g[i]!) * (i % 2 ? 2 : 1);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return CODE[(36 - (sum % 36)) % 36] === g[14];
}

const TOTAL_WORDS =
  /grand\s*total|net\s*(amount|payable|total)|amount\s*payable|total\s*(amount|payable|value)|invoice\s*(total|value)|bill\s*amount|\btotal\b/i;
const NOT_TOTAL = /sub\s*-?\s*total|total\s*(qty|quantity|items|discount|tax|gst|savings)|taxable/i;
const DATE_WORDS =
  /invoice\s*date|bill\s*date|date\s*of\s*(invoice|purchase)|\bdated?\b|order\s*date/i;

/** Reads the fields from the recognised text of a bill (lines top to bottom) */
export function readBill(text: string): BillFields {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const all = lines.join('\n');
  const out: BillFields = {};

  // Store: a known name anywhere; otherwise the first line that looks like a name
  const known = STORES.find(([re]) => re.test(all));
  if (known) out.store = { value: known[1], confidence: 'high' };
  else {
    const first = lines
      .slice(0, 5)
      .find(
        (l) =>
          /[a-z]{3}/i.test(l) &&
          !/invoice|receipt|bill|gstin|tax|date|phone|^\d/i.test(l) &&
          l.length <= 40,
      );
    if (first) out.store = { value: first.replace(/\s+/g, ' '), confidence: 'low' };
  }

  // Date: one next to "Invoice date" etc.; else the first date on the bill
  const labelled = lines.filter((l) => DATE_WORDS.test(l)).flatMap(datesIn);
  const anyDate = lines.flatMap(datesIn);
  if (labelled[0]) out.date = { value: labelled[0], confidence: 'high' };
  else if (anyDate[0]) out.date = { value: anyDate[0], confidence: 'low' };

  // Total: the largest amount on a "total" line (not subtotal or tax); else the largest amount
  let best: number | null = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (!TOTAL_WORDS.test(l) || NOT_TOTAL.test(l)) continue;
    // The amount may be on the same line or, in two-column layouts, the next one
    const nums = [
      ...amountsIn(l.replace(DATE_WORDS, '')),
      ...(amountsIn(lines[i + 1] ?? '').length ? amountsIn(lines[i + 1]!) : []),
    ].filter((p) => p >= 100);
    for (const p of nums) if (best === null || p > best) best = p;
  }
  if (best !== null) out.total = { value: best, confidence: 'high' };
  else {
    const amounts = lines
      .filter((l) => /₹|rs\.?|inr/i.test(l))
      .flatMap(amountsIn)
      .filter((p) => p >= 100);
    if (amounts.length) out.total = { value: Math.max(...amounts), confidence: 'low' };
  }

  // GSTIN: the first valid one (the seller's is printed first)
  for (const m of all
    .toUpperCase()
    .replace(/\s+(?=[0-9A-Z]{1,3}\b)/g, ' ')
    .matchAll(GSTIN_RE)) {
    const g = m[1]!;
    out.gstin = { value: g, confidence: gstinValid(g) ? 'high' : 'low' };
    if (gstinValid(g)) break;
  }

  // Brand: a known brand as a whole word, outside the store's own name
  const storeName = out.store?.value.toLowerCase();
  for (const b of BRANDS) {
    if (storeName && b.toLowerCase() === storeName) continue;
    const re = new RegExp(
      `(^|[^a-z])${b.replace(/[-\s]/g, '[-\\s]?')}([^a-z]|$)`,
      b === 'LG' || b === 'HP' || b === 'IFB' ? '' : 'i',
    );
    if (re.test(all)) {
      out.brand = { value: b, confidence: 'low' };
      break;
    }
  }
  return out;
}

const ONLINE =
  /^(amazon|flipkart|myntra|nykaa|tata cliq|jiomart|meesho|ajio|croma\.com|reliance digital online)$/i;

/** Stores that sell online, where a return window usually applies (Saved toast, Design Doc 6.4) */
export function isOnlineStore(store: string | null | undefined): boolean {
  return !!store && ONLINE.test(store.trim());
}

/**
 * Reads a bill of several pages. The first page counts most (the shop's name is there); a later one
 * fills in what it didn't have or wasn't sure of, such as the total of a long bill.
 */
export function readBillPages(pages: readonly string[]): BillFields {
  const out: Record<string, Found<unknown>> = {};
  for (const page of pages)
    for (const [key, found] of Object.entries(readBill(page)) as [string, Found<unknown>][]) {
      const has = out[key];
      if (!has || (has.confidence === 'low' && found.confidence === 'high')) out[key] = found;
    }
  return out as BillFields;
}

/**
 * What a paper seems to be, from its words, or null when they don't say. An invoice that mentions its
 * warranty is still an invoice, so an amount to pay or a GSTIN settles it first.
 */
export function paperKind(text: string): 'invoice' | 'warranty_card' | 'manual' | 'policy' | null {
  if (/tax\s*invoice|\binvoice\s*(no|date|number)|cash\s*memo|grand\s*total/i.test(text))
    return 'invoice';
  if (/policy\s*(no|number|schedule)|sum\s*(insured|assured)/i.test(text)) return 'policy';
  if (/(warranty|guarantee)\s*(card|certificate|registration)|वारंटी\s*कार्ड/i.test(text))
    return 'warranty_card';
  if (/(user|owner|instruction|operating)(['’]?s)?\s*(manual|guide)/i.test(text)) return 'manual';
  return null;
}
