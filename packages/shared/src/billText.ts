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
  /** What was bought, as the bill's table names it. Always a guess. */
  name?: Found<string>;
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
const STRONG_TOTAL =
  /grand\s*total|net\s*(amount|payable|total)|amount\s*payable|total\s*payable|invoice\s*(total|value)|bill\s*amount/i;
const NOT_TOTAL = /sub\s*-?\s*total|total\s*(qty|quantity|items|discount|tax|gst|savings)|taxable/i;
const DATE_WORDS =
  /invoice\s*date|bill\s*date|date\s*of\s*(invoice|purchase)|\bdated?\b|order\s*date/i;

/** A line of recognised text and where it stands on the page */
export interface PlacedLine {
  text: string;
  frame: { left: number; top: number; right: number; bottom: number };
}

/**
 * Puts a page's lines back into rows. A text recogniser returns blocks, so a table comes out column by
 * column and "Total" is nowhere near its amount. Cells of a row are joined with two spaces. Each cell
 * is compared with its neighbour, so a page photographed at a slant still works.
 */
export function rowsOf(lines: readonly PlacedLine[]): string {
  const middle = (l: PlacedLine) => (l.frame.top + l.frame.bottom) / 2;
  const height = (l: PlacedLine) => l.frame.bottom - l.frame.top;
  const rows: PlacedLine[][] = [];
  for (const l of [...lines].sort((a, b) => a.frame.left - b.frame.left)) {
    let best: PlacedLine[] | null = null;
    let gap = Infinity;
    for (const row of rows) {
      const last = row[row.length - 1]!;
      const away = Math.abs(middle(last) - middle(l));
      const beside = l.frame.left >= last.frame.right - height(last) / 2;
      if (beside && away < Math.min(height(last), height(l)) * 0.6 && away < gap) {
        best = row;
        gap = away;
      }
    }
    if (best) best.push(l);
    else rows.push([l]);
  }
  return rows
    .sort((a, b) => middle(a[0]!) - middle(b[0]!))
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
    const at = /\b(?:rupees|rs\.?|inr)\s+([a-z].*)$/i.exec(l);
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

/** A kind of goods, not a shop's or a thing's own name */
const KIND =
  /^(mobiles?|mobile phones?|phones?|laptops?|electronics?|electricals?|appliances|home appliances|large appliances|furnitures?|televisions?|accessories|sales|stores?|retail)$/i;

/** The shop's name without "M/s" before it or the accounting year after it ("& COMPANY 24-25") */
const shopName = (s: string) =>
  s
    .replace(/^(m\s*\/\s*s\.?|mis|m\.s\.)\s+/i, '')
    .replace(/\s*\(?\b(20)?\d\d\s*[-–/ ]\s*(20)?\d\d\)?$/, '')
    .replace(/\s+/g, ' ')
    .trim();

const TABLE_HEAD =
  /description\s*(of\s*(goods|services|product))?|\bparticulars\b|\b(item|product)s?\s*(name|details)?\b.*\b(qty|quantity|hsn|rate|price|amount|mrp)\b/i;
const NOT_A_THING =
  /total|[csi]gst|\bgst|\bhsn|\bqty|quantity|\brate\b|amount|rupees|discount|round(ed)?\s*off|invoice|thank|warranty|service|support|limited|\bltd|electronics$|\bstore|\bdate|customer|terms|www\.|@/i;

/** "1  LG Washing Machine FHM1408BDL  8450  1 PCS  27,957.62" -> the name in it, or null */
function thingIn(row: string): string | null {
  for (const cell of row.split(/\s{2,}/)) {
    const words = cell.replace(/^\d{1,2}[.)]?\s+/, '').split(/\s+/);
    while (
      words.length &&
      /^(₹?[\d.,%/-]+|rs\.?|pcs?\.?|nos?\.?|units?|each|x)$/i.test(words[words.length - 1]!)
    )
      words.pop();
    const name = words.join(' ').replace(/[\s,;:.-]+$/, '');
    if (/[a-z]{3}/i.test(name) && !KIND.test(name) && !NOT_A_THING.test(name) && name.length <= 80)
      return name;
  }
  return null;
}

/** Reads the fields from the recognised text of a bill (lines top to bottom) */
export function readBill(text: string): BillFields {
  const lines = text
    .split(/\r?\n/)
    // "Involce", "lnvoice": the recogniser's usual slips
    .map((l) => l.trim().replace(/\b[il1]nvo[il1]ce\b/gi, 'Invoice'))
    .filter(Boolean);
  const all = lines.join('\n');
  const out: BillFields = {};

  // Store: a known name anywhere; otherwise the first line that looks like a name
  const known = STORES.find(([re]) => re.test(all));
  if (known) out.store = { value: known[1], confidence: 'high' };
  else {
    // Above the buyer's name, and rather a line that says it is a business
    const buyer = lines.findIndex((l) => BUYER.test(l));
    const cells = lines
      .slice(0, buyer > 0 ? Math.min(buyer, 10) : 10)
      .flatMap((l, row) => l.split(/\s{2,}/).map((c) => ({ row, name: shopName(c) })))
      .filter(
        ({ name }) =>
          /[a-z]{3}/i.test(name) && !KIND.test(name) && !NOT_A_SHOP.test(name) && name.length <= 60,
      );
    const shop = cells.find((c) => BUSINESS.test(c.name)) ?? cells.find((c) => c.row < 5);
    if (shop) out.store = { value: shop.name, confidence: 'low' };
  }

  // Date: one next to "Invoice date" etc.; else the first date on the bill
  const labelled = lines.flatMap((l, i) => {
    if (!DATE_WORDS.test(l)) return [];
    const here = datesIn(l);
    return here.length ? here : datesIn(lines[i + 1] ?? ''); // printed under its label
  });
  const anyDate = lines.flatMap(datesIn);
  if (labelled[0]) out.date = { value: labelled[0], confidence: 'high' };
  else if (anyDate[0]) out.date = { value: anyDate[0], confidence: 'low' };

  // Total: what the bill writes in words. Else the largest amount on a "grand total" line, else on a
  // "total" line (not subtotal or tax), else the largest amount with a rupee sign
  const inWords = amountInWords(lines);
  if (inWords !== null) {
    const printed = lines.flatMap(amountsIn).includes(inWords);
    out.total = { value: inWords, confidence: printed ? 'high' : 'low' };
  } else {
    let best: { paise: number; sure: boolean; strong: boolean } | null = null;
    lines.forEach((l, i) => {
      if (!TOTAL_WORDS.test(l) || NOT_TOTAL.test(l)) return;
      // The amount is on the same line or, in two-column layouts, the next one
      const own = amountsIn(l.replace(DATE_WORDS, '')).filter((p) => p >= 100);
      const from = own.length ? l : (lines[i + 1] ?? '');
      const nums = own.length ? own : amountsIn(from).filter((p) => p >= 100);
      if (!nums.length) return;
      const paise = Math.max(...nums);
      const strong = STRONG_TOTAL.test(l);
      // Three amounts are a table's sums (value, CGST, SGST); lakhs with no ₹ or paise may be any number
      const sure =
        (strong || nums.length < 3) && (paise < 1e7 || /₹|rs\.?|inr|\.\d{2}\b/i.test(from));
      if (!best || (strong && !best.strong) || (strong === best.strong && paise > best.paise))
        best = { paise, sure, strong };
    });
    const found = best as { paise: number; sure: boolean } | null;
    if (found) out.total = { value: found.paise, confidence: found.sure ? 'high' : 'low' };
    else {
      const amounts = lines
        .filter((l) => /₹|rs\.?|inr/i.test(l))
        .flatMap(amountsIn)
        .filter((p) => p >= 100);
      if (amounts.length) out.total = { value: Math.max(...amounts), confidence: 'low' };
    }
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

  // What was bought: the first row under the table's heading, else a line that starts with the brand
  const head = lines.findIndex((l) => TABLE_HEAD.test(l) && !BUYER.test(l));
  let thing: string | null = null;
  if (head >= 0)
    for (const l of lines.slice(head + 1, head + 7)) {
      thing = thingIn(l);
      if (thing) break;
    }
  const brand = out.brand?.value.toLowerCase();
  if (!thing && brand)
    for (const l of lines) {
      const name = thingIn(l);
      if (name?.toLowerCase().startsWith(`${brand} `) && !name.includes(',')) {
        thing = name;
        break;
      }
    }
  if (thing) out.name = { value: thing, confidence: 'low' };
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
