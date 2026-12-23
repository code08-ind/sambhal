// Reading a bill's text (FR-CAP-4): store, purchase date, total and GSTIN, from what the phone's
// text recogniser returns. Rules only, no network. Each field says how sure it is, so Check details
// can mark weak guesses "Please check". Tuned for Indian bills: GST invoices, dd/mm dates,
// "Grand Total: Rs. 32,990.00", "₹" and Indian digit grouping.

import {
  COVER,
  asDigit,
  asLetter,
  KIND,
  labelledModel,
  serialIn,
  TABLE_HEAD,
  modelIn,
  type Thing,
  thingIn,
  thingsOn,
  tidyNumbers,
  warrantyIn,
} from './billThings';
import { addDays, localToday } from './dates';

export type Confidence = 'high' | 'low';
export interface Found<T> {
  value: T;
  confidence: Confidence;
}

export interface Bought {
  name: string;
  /** Paise, with its tax; null when the bill's sums don't agree */
  paise: number | null;
  model: string | null;
  /** Read by the AI only */
  brand?: string | null;
  serial?: string | null;
}

export interface BillFields {
  store?: Found<string>;
  /** 'YYYY-MM-DD' */
  date?: Found<string>;
  /** Paise */
  total?: Found<number>;
  gstin?: Found<string>;
  brand?: Found<string>;
  /** What was bought, as the bill's table names it. Always a guess. */
  name?: Found<string>;
  /** The first thing's own price in paise, when the bill has several */
  price?: Found<number>;
  model?: Found<string>;
  /** Serial number, IMEI or chassis number */
  serial?: Found<string>;
  /** The warranty the bill promises for the whole thing */
  months?: Found<number>;
  /** Longer ones on a part of it */
  parts?: Found<{ part: string; months: number }[]>;
  /** Everything bought, the first one first */
  things?: Found<Bought[]>;
}

// Stores whose name on a bill is enough to know them (as people write them)
const STORES: readonly [RegExp, string][] = [
  [/\bcrom[aā]\b/i, 'Croma'],
  [/\btanishq\b/i, 'Tanishq'],
  [/\bcaratlane\b/i, 'CaratLane'],
  [/\bajio\b/i, 'AJIO'],
  [/\bblinkit\b/i, 'Blinkit'],
  [/\bzepto\b/i, 'Zepto'],
  [/\binstamart\b/i, 'Swiggy Instamart'],
  [/\bbig\s*basket\b/i, 'BigBasket'],
  [/\bpepperfry\b/i, 'Pepperfry'],
  [/\burban\s*ladder\b/i, 'Urban Ladder'],
  [/\bfirstcry\b/i, 'FirstCry'],
  [/\blenskart\b/i, 'Lenskart'],
  [/\bshoppers\s*stop\b/i, 'Shoppers Stop'],
  [/\bbajaj\s*electronics\b/i, 'Bajaj Electronics'],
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
  'iQOO',
  'POCO',
  'Nothing',
  'Infinix',
  'Tecno',
  'Lava',
  'Vu',
  'Livpure',
  'Livguard',
  'Amaron',
  'Okaya',
  'Finolex',
  'Polycab',
  'Syska',
  'Wipro',
  'Borosil',
  'Hawkins',
  'Vidiem',
  'Maharaja Whiteline',
  'Dyson',
  'MSI',
  'Fossil',
  'Fastrack',
  'Fire-Boltt',
  'GoPro',
  'Fujifilm',
  'Seagate',
  'SanDisk',
  'Logitech',
  'Zebronics',
  'Portronics',
  'Ambrane',
  'Mivi',
  'Nilkamal',
  'Wakefit',
  'Sleepwell',
  'Duroflex',
  'Kelvinator',
  'Midea',
  'Toshiba',
  'Mitsubishi',
  'KTM',
  'Chetak',
  'Citroen',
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

const MONTHS =
  'january february march april may june july august september october november december'.split(
    ' ',
  );
/** "Nov", "Sept" or "November", but not "Marble" */
const monthOf = (word: string) =>
  MONTHS.findIndex((m) => m.startsWith(word.toLowerCase().replace(/^sept$/, 'sep'))) + 1;

const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // 31 Feb
  return `${y}-${pad(m)}-${pad(d)}`;
}

const DATE_RE = new RegExp(
  [
    /\b(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]*([a-z]{3,9})[\s\-/.,']*(\d{4}|\d{2})\b/, // 28 Nov 2026, 28-Nov-26
    /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, // 2026-11-28
    /\b(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(\d{4}|\d{2})\b/, // 28/11/2026
    /\b([a-z]{3,9})[\s.-]+(\d{1,2})(?:st|nd|rd|th)?[\s,.-]+(\d{4})\b/, // Nov 28, 2026
  ]
    .map((r) => r.source)
    .join('|'),
  'gi',
);

/** Every date in a line with where it stands, in the order written. Day first, as Indian bills do. */
function datesAt(line: string): { date: string; from: number; to: number }[] {
  const out: { date: string; from: number; to: number }[] = [];
  for (const m of line.matchAll(DATE_RE)) {
    let d: string | null = null;
    if (m[1]) d = isoDate(Number(m[3]), monthOf(m[2]!), Number(m[1]));
    else if (m[4]) d = isoDate(Number(m[4]), Number(m[5]), Number(m[6]));
    else if (m[7]) {
      const [a, b, y] = [Number(m[7]), Number(m[8]), Number(m[9])];
      // 11/28/2026 can only be the month first
      d = isoDate(y, b, a) ?? (b > 12 ? isoDate(y, a, b) : null);
    } else if (m[10]) d = isoDate(Number(m[12]), monthOf(m[10]), Number(m[11]));
    if (d) out.push({ date: d, from: m.index, to: m.index + m[0].length });
  }
  return out;
}
export const datesIn = (line: string): string[] => datesAt(line).map((d) => d.date);

// How much the words before a date say it is the day of buying
const NOT_THE_DAY =
  /\bdue|expir|\bexp\b|valid|deliver|\bmfg|manufact|birth|\bdob\b|\back|since|\bup\s*to|\btill\b|warrant|\bnext\b|w\.?e\.?f|print|install/i;
const DAY_LABEL =
  /(?:invoice|inv|bill|memo|receipt|order|purchase|due|delivery|expiry|ack)?\.?\s*(?:date\s*of\s*(?:invoice|purchase)|\bdate|\bdated|\bdt)\b/gi;
function dayScore(label: string): number {
  if (NOT_THE_DAY.test(label)) return 0;
  if (
    /(invoice|\binv|bill|memo|receipt|purchase)\W*(date|dated|dt)\b|date\s*of\s*(invoice|purchase)/i.test(
      label,
    )
  )
    return 4;
  if (/order/i.test(label)) return 2;
  return /\bdated?\b|\bdt\b/i.test(label) ? 3 : 1;
}

/** The day of buying: the invoice's date before the order's, never when payment is due */
function dayOn(lines: readonly string[], today: string): Found<string> | null {
  const found: { date: string; score: number }[] = [];
  // Labels waiting for dates printed under them
  let waiting: string[] = [];
  let waited = 0;
  for (const l of lines) {
    const here = datesAt(l);
    here.forEach((d, i) => {
      const own = l.slice(here[i - 1]?.to ?? 0, d.from);
      const above = waiting.length === here.length ? waiting[i]! : (waiting[0] ?? '');
      found.push({ date: d.date, score: dayScore(/\bda?te?d?\b/i.test(own) ? own : above || own) });
    });
    const labels = here.length ? [] : (l.match(DAY_LABEL) ?? []);
    if (labels.length) {
      waiting = labels;
      waited = 0;
    } else if (here.length || ++waited > 1) waiting = [];
  }
  // A phone's clock may be a day behind the shop's
  const possible = found.filter((f) => f.score > 0);
  const real = possible.filter((f) => f.date <= addDays(today, 1));
  const from = real.length ? real : possible;
  const best = from.reduce<(typeof from)[number] | null>(
    (a, b) => (!a || b.score > a.score ? b : a),
    null,
  );
  return best && { value: best.date, confidence: best.score > 1 && real.length ? 'high' : 'low' };
}

/** Amounts in a line, in paise: "Rs. 32,990.00", "₹ 1,23,456", "32990.5" */
export function amountsIn(line: string): number[] {
  const out: number[] = [];
  for (const m of line.matchAll(
    /(?<![-\d])(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?/gi,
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

const STRONG_TOTAL =
  /grand\s*total|\bg\.?\s*total|net\s*(amount|amt|payable|total)|amount\s*(payable|paid)|total\s*(payable|paid)|total\s*after\s*tax|(invoice|bill)\s*(total|value|amount)|total\s*(invoice|bill)|you\s*pay|\bpayable\b/i;
const TOTAL_WORDS = new RegExp(`${STRONG_TOTAL.source}|total\\s*(amount|value)|\\btotal\\b`, 'i');
const NOT_TOTAL =
  /sub\s*-?\s*total|total\s*(no\b|qty|quantity|items|pieces|discount|tax|[csi]?gst|savings?|mrp|before)|taxable|before\s*tax|\bsaved?\b|exchange|balance|advance|reverse|tax\s*payable/i;

/** A line of recognised text and where it stands on the page */
export interface PlacedLine {
  text: string;
  frame: { left: number; top: number; right: number; bottom: number };
}

/** How far a page leans: the slope at which the most lines stand level with another */
function slopeOf(lines: readonly PlacedLine[], tall: number): number {
  if (lines.length < 4) return 0;
  let best = { slope: 0, score: 0 };
  // Up to 8 degrees either way, the straightest first
  for (let step = 0; step <= 64; step++)
    for (const slope of step ? [step / 450, -step / 450] : [0]) {
      const at = lines
        .map(({ frame: f }) => (f.top + f.bottom) / 2 - ((f.left + f.right) / 2) * slope)
        .sort((a, b) => a - b);
      let score = 0;
      for (let i = 1; i < at.length; i++)
        score += Math.max(0, 1 - (at[i]! - at[i - 1]!) / (tall * 0.3));
      if (score > best.score * 1.02) best = { slope, score };
    }
  return best.slope;
}

/**
 * Puts a page's lines back into rows. A text recogniser returns blocks, so a table comes out column by
 * column and "Total" is nowhere near its amount. Cells of a row are joined with two spaces. The page is
 * straightened first, and each cell is compared with its neighbour, so one photographed at a slant or
 * a little curled still works.
 */
export function rowsOf(lines: readonly PlacedLine[]): string {
  const heights = lines.map((l) => l.frame.bottom - l.frame.top).sort((a, b) => a - b);
  // Long lines of a leaning page have tall boxes, so rather a short one's
  const tall = heights[Math.floor(heights.length / 4)] ?? 0;
  const slope = slopeOf(lines, tall);
  const placed = lines.map(({ text, frame: f }) => ({
    text,
    left: f.left,
    right: f.right,
    middle: (f.top + f.bottom) / 2 - ((f.left + f.right) / 2) * slope,
    height: Math.max(tall / 2, f.bottom - f.top - (f.right - f.left) * Math.abs(slope)),
  }));
  const rows: (typeof placed)[] = [];
  for (const l of placed.sort((a, b) => a.left - b.left)) {
    let best: typeof placed | null = null;
    let gap = Infinity;
    for (const row of rows) {
      const last = row[row.length - 1]!;
      const away = Math.abs(last.middle - l.middle);
      const beside = l.left >= last.right - last.height / 2;
      if (beside && away < Math.min(last.height, l.height) * 0.6 && away < gap) {
        best = row;
        gap = away;
      }
    }
    if (best) best.push(l);
    else rows.push([l]);
  }
  return rows
    .sort((a, b) => a[0]!.middle - b[0]!.middle)
    .map((row) => row.map((l) => l.text.trim()).join('  '))
    .join('\n');
}

const SMALL =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const NUMBER_WORDS: Record<string, number> = {
  ...Object.fromEntries(SMALL.map((w, i) => [w, i])),
  ...Object.fromEntries(TENS.map((w, i) => [w, (i + 2) * 10])),
  fourty: 40,
  hundred: 100,
  thousand: 1e3,
  lakh: 1e5,
  lakhs: 1e5,
  lac: 1e5,
  lacs: 1e5,
  crore: 1e7,
  crores: 1e7,
};

// Sums in words that aren't the price: insurance, what is left to pay, offers
const NOT_THE_PRICE =
  /\btax\b|\b(up\s*to|insur\w*|balance|advance|deposit|worth|win|save|savings?|cashback|discount|exchange|emi)\b/i;

/** One letter read wrongly ("Hundrcd") */
const nearly = (a: string, b: string) =>
  a.length === b.length && a.length >= 5 && [...a].filter((c, i) => c !== b[i]).length === 1;

/** "Six Thousand Eight Hundred" -> 6800; null when a word isn't a number */
function numberFromWords(words: string): number | null {
  let total = 0;
  let part = 0;
  let any = false;
  for (const w of words.toLowerCase().split(/[^a-z]+/)) {
    if (!w || w === 'and') continue;
    const known = w in NUMBER_WORDS ? w : Object.keys(NUMBER_WORDS).find((k) => nearly(w, k));
    if (!known) return null;
    const n = NUMBER_WORDS[known]!;
    any = true;
    if (n === 100) part = (part || 1) * 100;
    else if (n > 100) {
      total += (part || 1) * n;
      part = 0;
    } else part += n;
  }
  return any ? total + part : null;
}

/**
 * The amount a bill writes in words, in paise. The surest thing on it: a misread digit changes a price,
 * a misread letter doesn't. The tax is often in words too, so that line is left out.
 */
export function amountInWords(lines: readonly string[]): number | null {
  let best: number | null = null;
  lines.forEach((l, i) => {
    // "Rupees ... Only", or under "Amount in words" with no "Rupees"
    const at =
      /\b(?:rupees|rs\.?|inr)\s+([a-z].*)$/i.exec(l) ??
      (/in\s*words\W*$/i.test(lines[i - 1] ?? '') ? /^([a-z].*)$/i.exec(l) : null) ??
      /in\s*words\W*([a-z].*\bonly\b.*)$/i.exec(l);
    if (!at || NOT_THE_PRICE.test(l) || /\btax\s*amount\b(?!.*only)/i.test(lines[i - 1] ?? ''))
      return;
    const said = /\bonly\b/i.test(at[1]!) ? at[1]! : `${at[1]!} ${lines[i + 1] ?? ''}`;
    const upTo = /^(.*?)\s*\bonly\b/i.exec(said)?.[1];
    if (!upTo) return;
    const paise = /^(.*?)\band\s+([a-z\s]+?)\s*pai\w+$/i.exec(upTo);
    const rupees = numberFromWords(paise ? paise[1]! : upTo);
    const rest = paise ? numberFromWords(paise[2]!) : 0;
    if (rupees === null || rest === null || rest > 99) return;
    const value = rupees * 100 + rest;
    if (value >= 100 && (best === null || value > best)) best = value;
  });
  return best;
}

const BUSINESS =
  /\b(compan\w*|co\.|electronics?|electricals?|traders?|trading|stores?|enterprises?|agenc\w+|sales|sons|bros|brothers|mart|jewell?ers?|motors?|mobiles?|furnitures?|appliances|retail|limited|ltd|pvt|llp)\b/i;
const NOT_A_SHOP =
  /invoice|receipt|\bbill\b|gstin|\btax\b|\bdated?\b|phone|mobile\s*no|e-?mail|www\.|@|\bno\b\s*[.:]|original|duplicate|recipient|state\s*name|^\d|:\s*\S*\d/i;
const BUYER = /\b(buyer|bill(ed)?\s*to|ship(ped)?\s*to|consignee|customer|sold\s*to)\b/i;

/** The shop's name without "M/s" before it or the accounting year after it ("& COMPANY 24-25") */
const shopName = (s: string) =>
  s
    .replace(/^(m\s*\/\s*s\.?|mis|m\.s\.)\s+/i, '')
    .replace(/\s*\(?\b(20)?\d\d\s*[-–/ ]\s*(20)?\d\d\)?$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Where shops and brands are named that have nothing to do with the bill: offers, ways to pay */
const ADVERT =
  /\bemi\b|\boffers?\b|\bpay\b|\bwin\b|worth|voucher|gift\s*card|finserv|cashback|\bcard\b|\bbank\b|wallet|also\s*available/i;

function shopOn(lines: readonly string[]): Found<string> | null {
  // Above the buyer's name, and rather a line that says it is a business
  const buyer = lines.findIndex((l) => BUYER.test(l));
  const cells = lines
    .slice(0, buyer > 0 ? Math.min(buyer, 10) : 10)
    .flatMap((l, row) => l.split(/\s{2,}/).map((c) => ({ row, name: shopName(c) })))
    .filter(
      ({ name }) =>
        /[a-z]{3}/i.test(name) && !KIND.test(name) && !NOT_A_SHOP.test(name) && name.length <= 60,
    );
  const business = cells.find((c) => BUSINESS.test(c.name));
  // A known name: at the top, or its website anywhere. Lower down it may only be mentioned.
  let mentioned: string | null = null;
  for (const [row, l] of lines.entries()) {
    if (ADVERT.test(l)) continue;
    const known = STORES.find(([re]) => re.test(l));
    if (!known) continue;
    if (row < 8 || /\.(in|com)\b|sold\s*by/i.test(l))
      return { value: known[1], confidence: 'high' };
    mentioned ??= known[1];
  }
  const shop = business?.name ?? mentioned ?? cells.find((c) => c.row < 5)?.name;
  return shop ? { value: shop, confidence: 'low' } : null;
}

function totalOn(lines: readonly string[]): Found<number> | null {
  const everywhere = lines.flatMap(amountsIn);
  const inWords = amountInWords(lines);
  if (inWords !== null)
    return { value: inWords, confidence: everywhere.includes(inWords) ? 'high' : 'low' };
  // Else the largest amount on a "grand total" line, else on a "total" line (not subtotal or tax),
  // else the largest amount with a rupee sign
  let best: { paise: number; sure: boolean; strong: boolean } | null = null;
  lines.forEach((l, i) => {
    if (!TOTAL_WORDS.test(l) || NOT_TOTAL.test(l)) return;
    // The amount is on the same line or, in two-column layouts, the next one
    const own = amountsIn(l).filter((p) => p >= 100);
    if (!own.length && TABLE_HEAD.test(l)) return; // a column's heading
    const from = own.length ? l : (lines[i + 1] ?? '');
    const nums = own.length ? own : amountsIn(from).filter((p) => p >= 100);
    if (!nums.length) return;
    const paise = Math.max(...nums);
    const strong = STRONG_TOTAL.test(l);
    // Three amounts are a table's sums (value, CGST, SGST); lakhs with no ₹ or paise may be any number
    const sure =
      (strong || nums.length < 3 || everywhere.filter((p) => p === paise).length > 1) &&
      (paise < 1e7 || /₹|rs\.?|inr|\.\d{2}\b/i.test(from));
    if (!best || (strong && !best.strong) || (strong === best.strong && paise > best.paise))
      best = { paise, sure, strong };
  });
  const found = best as { paise: number; sure: boolean } | null;
  if (found) return { value: found.paise, confidence: found.sure ? 'high' : 'low' };
  const amounts = lines
    .filter((l) => /₹|rs\.?|inr/i.test(l) && !ADVERT.test(l))
    .flatMap(amountsIn)
    .filter((p) => p >= 100);
  return amounts.length ? { value: Math.max(...amounts), confidence: 'low' } : null;
}

/** The shop's GSTIN, not the buyer's. Letters read for digits are put right: its last character checks it. */
function gstinOn(lines: readonly string[]): Found<string> | null {
  const found: { value: string; valid: boolean; buyers: boolean }[] = [];
  let buyers = false;
  for (const l of lines) {
    if (BUYER.test(l)) buyers = true;
    if (/seller|supplier|sold\s*by|\bour\b/i.test(l)) buyers = false;
    const line = l.toUpperCase().replace(/\s+(?=[0-9A-Z]{1,3}\b)/g, ' ');
    for (const m of `${line} ${line.replace(/(?<=[0-9A-Z]) (?=[0-9A-Z])/g, '')}`.matchAll(
      /(?<![0-9A-Z])[0-9A-Z]{15}(?![0-9A-Z])/g,
    )) {
      const as = [...m[0]].map((c, i) =>
        i < 2 || (i > 6 && i < 11) ? asDigit(c) : i < 7 || i === 11 || i === 13 ? asLetter(c) : c,
      );
      const value = as.join('');
      if (!/^([0-3]\d|9[79])[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) continue;
      const valid = gstinValid(value);
      // Changed and still wrong: it was something else
      if (valid || value === m[0]) found.push({ value, valid, buyers });
    }
  }
  const best =
    found.find((f) => f.valid && !f.buyers) ?? found.find((f) => f.valid) ?? found[0] ?? null;
  return best && { value: best.value, confidence: best.valid && !best.buyers ? 'high' : 'low' };
}

/** Lines of goods whose maker isn't named */
const MAKERS: readonly [RegExp, string][] = [
  [/\b(iphone|ipad|macbook|airpods|imac)\b/i, 'Apple'],
  [/\bgalaxy\b/i, 'Samsung'],
  [/\bbravia\b/i, 'Sony'],
];
/** The brand named first in the text. Most are also ordinary words, so elsewhere a capital is needed. */
function brandIn(text: string, not: string | undefined, anyCase: boolean): string | null {
  let best: { at: number; brand: string } | null = null;
  for (const brand of BRANDS) {
    if (not && brand.toLowerCase() === not) continue;
    const m = new RegExp(
      `(?<![a-z])${brand.replace(/[-\s]/g, '[-\\s]?')}(?![a-z])`,
      /^(LG|HP|IFB)$/.test(brand) ? '' : 'i',
    ).exec(text);
    if (!m || (!anyCase && /^[a-z]/.test(m[0]) && !/^([a-z]|Realme|Vivo|Oppo|OnePlus)/.test(brand)))
      continue;
    if (!best || m.index < best.at || (m.index === best.at && brand.length > best.brand.length))
      best = { at: m.index, brand };
  }
  return best?.brand ?? MAKERS.find(([re]) => re.test(text))?.[1] ?? null;
}

/** Reads the fields from the recognised text of a bill (lines top to bottom) */
export function readBill(text: string, today: string = localToday()): BillFields {
  const lines = text
    .split(/\r?\n/)
    // "Involce", "lnvoice", "GSTlN": the recogniser's usual slips
    .map((l) =>
      l
        .trim()
        .replace(/\b[il1]nvo[il1]ce\b/gi, 'Invoice')
        .replace(/\bGST[l1]N\b/g, 'GSTIN'),
    )
    .filter(Boolean);
  // Prices and dates are read from these; names and codes from the lines as they are
  const tidy = lines.map(tidyNumbers);
  const out: BillFields = {};
  const put = <K extends keyof BillFields>(key: K, found: BillFields[K] | null) => {
    if (found) out[key] = found;
  };
  put('store', shopOn(lines));
  put('date', dayOn(tidy, today));
  put('total', totalOn(tidy));
  put('gstin', gstinOn(lines));

  // What was bought: the table's rows, else a line that starts with a brand
  const store = out.store?.value.toLowerCase();
  let things: Thing[] = thingsOn(lines, BUYER);
  const useful = lines.filter((l) => !ADVERT.test(l));
  if (!things.some((t) => !t.extra)) {
    const elsewhere = brandIn(useful.join('\n'), store, false);
    for (const l of elsewhere ? lines : []) {
      const name = thingIn(l);
      if (name?.toLowerCase().startsWith(`${elsewhere!.toLowerCase()} `) && !name.includes(',')) {
        things = [{ name, paise: null, model: null, extra: false }];
        things[0]!.model = modelIn(name);
        break;
      }
    }
  }
  const goods = things.filter((t) => !t.extra);
  const first = goods[0];
  const inName = first && brandIn(first.name, store, true);
  const brand = inName ?? brandIn(useful.join('\n'), store, false);
  if (brand) out.brand = { value: brand, confidence: inName ? 'high' : 'low' };
  if (first) {
    out.name = { value: first.name, confidence: 'low' };
  }
  // "₹3,499" read as "73,499": the sign taken for a digit, when the thing's own price says so
  const read = out.total && String(out.total.value);
  const less = read && /^[273]\d{4,}$/.test(read) ? Number(read.slice(1)) : 0;
  if (less >= 100_00 && things.length === 1 && things[0]!.paise === less)
    out.total = { value: less, confidence: 'low' };

  // Several things: each one's own price, with its share of the tax if that is added below
  const sum = things.reduce((n, t) => n + (t.paise ?? 0), 0);
  const total = out.total?.value ?? 0;
  const share = Math.abs(sum - total) <= 100 ? 1 : total / (sum || 1);
  const agree = things.every((t) => t.paise !== null) && share >= 0.5 && share <= 1.5;
  if (first)
    out.things = {
      value: goods.map(({ name, paise, model }) => ({
        name,
        paise: agree ? (share === 1 ? paise : Math.round((paise! * share) / 100) * 100) : null,
        model,
      })),
      confidence: 'low',
    };
  const own = out.things?.value[0]?.paise;
  if (own && (goods.length > 1 || things.some((t) => t.extra && COVER.test(t.name))))
    out.price = { value: own, confidence: 'low' };
  const labelled = labelledModel(lines);
  const model = labelled ?? first?.model;
  if (model) out.model = { value: model, confidence: 'low' };
  const serial = serialIn(lines);
  if (serial && serial.value !== model)
    out.serial = { value: serial.value, confidence: serial.sure ? 'high' : 'low' };
  const { months, parts } = warrantyIn(lines);
  if (months) out.months = { value: months, confidence: 'low' };
  if (parts.length) out.parts = { value: parts, confidence: 'low' };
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
export function readBillPages(pages: readonly string[], today: string = localToday()): BillFields {
  const out: Record<string, Found<unknown>> = {};
  for (const page of pages)
    for (const [key, found] of Object.entries(readBill(page, today)) as [
      string,
      Found<unknown>,
    ][]) {
      const has = out[key];
      if (!has || (has.confidence === 'low' && found.confidence === 'high')) out[key] = found;
    }
  // A long bill's things go on over the page
  const fields = out as BillFields;
  const things =
    pages.length > 1 ? pages.flatMap((p) => readBill(p, today).things?.value ?? []) : [];
  const each = things.filter((t, i) => things.findIndex((o) => o.name === t.name) === i);
  if (fields.things && each.length > fields.things.value.length)
    fields.things = { ...fields.things, value: each };
  return fields;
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
