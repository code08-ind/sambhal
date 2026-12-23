// What was bought, from a bill's rows (FR-CAP-4): each thing with its price, the model, the serial number
// or IMEI, and the warranty the bill itself promises. billText.ts reads the rest.

/** Letters read for digits and back: only where the place says which it must be */
const TO_DIGIT: Record<string, string> = {
  O: '0',
  o: '0',
  Q: '0',
  D: '0',
  I: '1',
  l: '1',
  L: '1',
  '|': '1',
  Z: '2',
  S: '5',
  G: '6',
  B: '8',
};
const TO_LETTER: Record<string, string> = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 6: 'G', 8: 'B' };
export const asDigit = (c: string) => TO_DIGIT[c] ?? c;
export const asLetter = (c: string) => TO_LETTER[c] ?? c;

/**
 * A line's prices and dates as they were printed: "28,99O.OO", "O5/O9/2O26", "52, 990.00" and
 * "52.990.00". Codes without , . / or - in them are left alone.
 */
export function tidyNumbers(line: string): string {
  return line
    .replace(/(?<![A-Za-z0-9])[\dOoQIl|SB][\dOoQIl|SB.,/-]*[\dOoQIl|SB](?![A-Za-z0-9])/g, (t) => {
      const digits = t.replace(/\D/g, '').length;
      const letters = t.replace(/[^A-Za-z|]/g, '').length;
      return letters && digits > letters && /[.,/-]/.test(t)
        ? t.replace(/[OoQIl|SB]/g, asDigit)
        : t;
    })
    .replace(/(\d\.\d{1,2})[^\w\s.,/)%-]+(?=\s|$)/g, '$1') // a speck after it
    .replace(/(\d),\s(\d{2,3}(?:,\d{3})*\.\d{2})(?!\d)/g, '$1,$2')
    .replace(/(?<![\d.])(\d{1,3})\.(\d{3})\.(\d{2})(?![\d.])/g, '$1,$2.$3');
}

export interface Thing {
  name: string;
  /** Its own amount, in paise */
  paise: number | null;
  model: string | null;
  /** Not goods: delivery, installation, a protection plan */
  extra: boolean;
}

/** A kind of goods, not a shop's or a thing's own name */
export const KIND =
  /^(mobiles?|mobile phones?|phones?|laptops?|electronics?|electricals?|appliances|home appliances|large appliances|furnitures?|televisions?|accessories|sales|stores?|retail)$/i;
export const TABLE_HEAD =
  /description\s*(of\s*(goods|services|product))?|\bparticulars\b|\b(item|product)s?\s*(name|details)?\b.*\b(qty|quantity|hsn|rate|price|amount|mrp|total)\b/i;
const HEAD_WORD =
  /descri|particular|\bqty|quantity|\brate|amount|price|\bhsn|\bsac\b|\bmrp|\bs\.?\s*no|\bs[rl]\b|total|^per$|\bitems?\b|product|\bmodel|serial|discount|purity|\bwt\b|weight|making|\bunit|\btax|gst|value|\buom|\bamt|colou?r|\bimei|chassis|engine\s*no|\bcode\b|\bdisc\b/i;
const NOT_A_THING =
  /total|[csi]gst|\bgst|\bhsn|\bqty|quantity|\brate\b|amount|\bamt\b|rupees|discount|round(ed)?\s*off|invoice|thank|warrant|guarant|\bservice\b|support|limited|\bltd|electronics$|\bstore|\bdate|customer|terms|www\.|@|\bcess\b|\bsaving|\bbalance\b|\badvance\b|\bpaid\b|\bimei\b|\bserial\b/i;
/** A row of a table's headings: "Item  Qty  Amount", or "Model  Colour  Chassis No.  Amount" */
function isHead(line: string): boolean {
  if (TABLE_HEAD.test(line)) return true;
  const cells = line.split(/\s{2,}/);
  return cells.length > 2 && cells.every((c) => HEAD_WORD.test(c) && !/\d/.test(c));
}
/** "Chassis No : ...", "S/N: ...": a label and its value */
const LABELLED = /^[a-z][a-z\s./#]{0,24}:|\b(no|number)\b\.?\s*[a-z0-9/-]*\d{3}/i;
const EXTRA =
  /deliver|shipping|freight|install|handling|protection|extended|insur|carry\s*bag|convenience|packing|gift\s*wrap|demo\b|exchange|registration|\bcharges?\b/i;
/** Sold beside the thing, with a price of its own */
export const COVER = /protection|extended|insur|care\s*\+|careplus/i;
const END_OF_TABLE =
  /^\W*(sub\s*-?\s*total|grand|net\s|total|g\.?\s*total|taxable|[csiu]t?gst|round|amount\s|rupees|inr\s|invoice\s*total|terms|bank\s)/i;

const UNIT =
  /^\d+(\.\d+)?(gb|tb|mb|l|ltrs?|w|kw|v|ah|mah|mm|cm|inch|in|t|ton|kg|g|hz|mp|k|kt|kva|va|ml|x|star|pcs?|nos?|hp|rpm|m|ft|watts?|yrs?|years?|months?)$/i;

/** A maker's code: capitals and digits together, not "253L" or "128GB" */
function modelLike(word: string): boolean {
  const w = word.replace(/[(),;:]/g, '');
  return (
    /^[A-Z0-9][A-Z0-9/.-]{4,21}$/.test(w) &&
    /[A-Z]/.test(w) &&
    (w.match(/\d/g)?.length ?? 0) >= 2 &&
    !UNIT.test(w) &&
    !/^B0[A-Z0-9]{8}$/.test(w) && // Amazon's own number for it
    !/^\d+[/.-]\d/.test(w)
  );
}
export const modelIn = (text: string): string | null =>
  text
    .split(/\s+/)
    .filter(modelLike)
    .map((w) => w.replace(/[(),;:]/g, '').replace(/[.-]+$/, ''))
    .sort((a, b) => b.length - a.length)[0] ?? null;

const TAIL = /^(₹?-?[\d.,%/-]+|₹|rs\.?|pcs?\.?|nos?\.?|units?|each|x)$/i;

/** "1  LG Washing Machine FHM1408BDL  8450  1 PCS  27,957.62" -> the name in it, or null */
export function thingIn(row: string): string | null {
  for (const cell of row.split(/\s{2,}/)) {
    const words = cell.replace(/^\d{1,2}[.)]?\s+/, '').split(/\s+/);
    while (words.length && TAIL.test(words[words.length - 1]!)) words.pop();
    const name = words.join(' ').replace(/[\s,;:.-]+$/, '');
    if (
      /[a-z]{3}/i.test(name) &&
      !KIND.test(name) &&
      !NOT_A_THING.test(name) &&
      !LABELLED.test(name) &&
      name.length <= 80
    )
      return name;
  }
  return null;
}

/** The last price in a row, in paise: "3,499.00", "₹2,150", "3700/-" */
function lastPrice(row: string): number | null {
  const words = tidyNumbers(row).trim().split(/\s+/);
  while (words.length && /^(nos?\.?|pcs?\.?|units?|₹|rs\.?)$/i.test(words[words.length - 1]!))
    words.pop();
  const m =
    /^(?:₹|rs\.?|[^\d\s-]{1,2})?(\d{1,3}(?:,\d{2,3})+|\d{2,6})(?:\.(\d{1,2}))?(?:\/-?)?$/i.exec(
      words[words.length - 1] ?? '',
    );
  return m ? Number(m[1]!.replace(/,/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}

/** The rows of the bill's table */
export function thingsOn(lines: readonly string[], buyer: RegExp): Thing[] {
  const head = lines.findIndex((l) => isHead(l) && !buyer.test(l));
  if (head < 0) return [];
  const out: Thing[] = [];
  const heads = lines[head]!.split(/\s{2,}/);
  const modelAt = heads.findIndex((h) => /^model/i.test(h));
  // "Vehicle Description  Honda Activa 6G": the thing stands beside its label
  const beside = heads.filter((h) => !HEAD_WORD.test(h)).join('  ');
  const first = beside && heads.length <= 3 ? thingIn(beside) : null;
  if (first) return [{ name: first, paise: null, model: modelIn(first), extra: false }];

  let since = 0; // lines since the last thing began, or since its name went on
  let cut = ''; // "CU-", a code that goes on below
  for (const l of lines.slice(head + 1, head + 41)) {
    if (END_OF_TABLE.test(l)) {
      if (out.length) break;
      continue;
    }
    const cells = l.split(/\s{2,}/);
    // Headings in two rows: "Unit  Net  Tax" over "Price  Amount  Rate"
    const headed = cells.filter((c) => HEAD_WORD.test(c)).length;
    if (!out.length && !/\d/.test(l) && headed > cells.length / 2) continue;
    const last = out[out.length - 1];
    const name = thingIn(l);
    const paise = lastPrice(l);
    since++;
    if (name && (paise !== null || !last)) {
      const column = modelAt >= 0 && cells.length === heads.length ? cells[modelAt]! : null;
      const model = column && /\d/.test(column) ? column : modelIn(name);
      out.push({ name, paise, model, extra: EXTRA.test(name) });
      since = 0;
      cut = /(\S+-)(?:\s{2,}|$)/.exec(l)?.[1] ?? '';
    } else if (last) {
      last.paise ??= paise;
      if (paise !== null || since > 2 || LABELLED.test(l.trim())) continue;
      const code = l.trim();
      if (/^\S+$/.test(code) && modelLike(code)) {
        const whole = since === 1 && cut.length > 2 ? cut + code : code;
        last.model ??= whole.replace(/[(),;:]/g, '');
      } else if (name && since === 1 && `${last.name} ${name}`.length <= 110) {
        last.name = `${last.name} ${name}`; // a long name goes on
        last.model ??= modelIn(name);
      }
    }
  }
  return out;
}

/** "Model No: FHM1408BDL" */
export function labelledModel(lines: readonly string[]): string | null {
  for (const l of lines) {
    const m =
      /\bmodel\s*(?:(?:no|number|name|code)\b\s*[.:#-]*|[:#])\s*([A-Z0-9][^\s,;]*(?: [A-Z0-9][^\s,;]*){0,2})/i.exec(
        l,
      );
    if (m && /\d/.test(m[1]!) && m[1]!.length <= 30) return m[1]!.replace(/[.:-]+$/, '');
  }
  return null;
}

/** The check digit of a phone's IMEI */
export function imeiValid(n: string): boolean {
  if (!/^\d{15}$/.test(n)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    const d = Number(n[i]) * (i % 2 ? 2 : 1);
    sum += d > 9 ? d - 9 : d;
  }
  return sum % 10 === 0;
}

const CODE = '([A-Z0-9][A-Z0-9/-]{4,24})(?![A-Z0-9])';
/** Surest first. "Sr. No." is also a table's row number, so it must be followed by something long. */
const SERIALS: readonly [RegExp, number][] = [
  [
    new RegExp(
      `\\bimei\\b[\\s/,&]*(?:s[rl]\\.?\\s*no)?\\s*(?:no|number)?\\.?\\s*(?:\\d(?=\\s*[.:#)-]))?\\s*[.:#)-]*\\s*${CODE}`,
      'i',
    ),
    14,
  ],
  [new RegExp(`\\b(?:serial|serlal|seria1)\\s*(?:no|number|num|#)?\\s*[.:#-]*\\s*${CODE}`, 'i'), 5],
  [new RegExp(`\\bs\\s*/\\s*no?\\b\\s*[.:#-]*\\s*${CODE}`, 'i'), 5],
  [new RegExp(`\\bsn\\s*[:#]\\s*${CODE}`, 'i'), 5],
  [new RegExp(`\\bservice\\s*tag\\s*(?:no)?\\s*[.:#-]*\\s*${CODE}`, 'i'), 5],
  [new RegExp(`\\bs[rlI1]\\.?\\s*(?:no|number)\\b\\s*[.:#-]*\\s*${CODE}`, 'i'), 7],
  [
    new RegExp(
      `\\b(?:chassis|frame|vin|machine|battery|batt)\\s*(?:no|number)?\\s*[.:#-]*\\s*${CODE}`,
      'i',
    ),
    8,
  ],
];

export function serialIn(lines: readonly string[]): { value: string; sure: boolean } | null {
  const fits = (v: string | undefined, least: number) =>
    !!v && v.length >= least && (v.match(/\d/g)?.length ?? 0) >= 2;
  for (const [re, least] of SERIALS)
    for (const [i, l] of lines.entries()) {
      const got = re.exec(l)?.[1];
      if (fits(got, least)) return { value: got!, sure: imeiValid(got!) };
      // Under its label, alone
      const next = lines[i + 1]?.trim() ?? '';
      if (
        /\b(imei|serial|s\s*\/\s*n)\s*(no|number)?\s*[.:]*$/i.test(l) &&
        /^[A-Z0-9/-]{5,25}$/i.test(next) &&
        fits(next, 5)
      )
        return { value: next, sure: imeiValid(next) };
    }
  // In a column of its own
  for (const [i, l] of lines.entries()) {
    const heads = l.split(/\s{2,}/);
    const at = heads.findIndex((h) => /^(serial|imei|s\/n|chassis|frame|vin\b)/i.test(h));
    const cells = lines[i + 1]?.split(/\s{2,}/) ?? [];
    if (at >= 0 && heads.length > 2 && cells.length === heads.length && fits(cells[at], 5))
      return { value: cells[at]!, sure: imeiValid(cells[at]!) };
  }
  const phone = lines.flatMap((l) => l.match(/(?<!\d)\d{15}(?!\d)/g) ?? []).find(imeiValid);
  return phone ? { value: phone, sure: true } : null;
}

// Warranty ------------------------------------------------------------------------------------------

const COUNT: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  eighteen: 18,
  twenty: 20,
};
const LENGTH = new RegExp(
  `\\b(\\d{1,3}|${Object.keys(COUNT).join('|')})\\s*(?:\\(\\s*\\w+\\s*\\)\\s*)?-?\\s*(years?|yrs?|months?|mths?)\\b`,
  'i',
);
const PARTS =
  /\b(compressor|motor|display|panel|battery|pcb|magnetron|tank|heating element|burner|engine|frame|adapter|charger|inverter)s?\b/gi;

/** What the bill promises: for the whole thing, and for parts with a longer one of their own */
export function warrantyIn(lines: readonly string[]): {
  months: number | null;
  parts: { part: string; months: number }[];
} {
  let months: number | null = null;
  const parts: { part: string; months: number }[] = [];
  for (const l of lines) {
    if (!/warrant|guarant/i.test(l) || /\b(no|without|void)\s+(any\s+)?(warrant|guarant)/i.test(l))
      continue;
    for (const clause of l.split(/\band\b|[+,;&(]|\s{2,}/i)) {
      const m = LENGTH.exec(clause);
      // An extended warranty is sold apart: it may be an offer, and starts after the maker's
      if (!m || /exten/i.test(clause)) continue;
      const n = COUNT[m[1]!.toLowerCase()] ?? Number(m[1]);
      const long = /^y/i.test(m[2]!) ? n * 12 : n;
      if (long < 1 || long > 300) continue;
      const part = [...clause.matchAll(PARTS)].pop()?.[1]!.toLowerCase();
      if (!part) {
        if (long <= 120) months ??= long;
      } else {
        const name = part === 'pcb' ? 'PCB' : part[0]!.toUpperCase() + part.slice(1);
        if (!parts.some((p) => p.part === name)) parts.push({ part: name, months: long });
      }
    }
  }
  return { months, parts };
}
