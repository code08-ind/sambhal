// Add by voice (FR-CAP-8): the thing, shop, day, price and warranty in a spoken sentence, in English,
// Hindi or both at once. Rules only, on the phone. The user always checks the result in the form.
import { BRANDS, type Confidence, type Found } from './billText';
import { addDays, addMonths } from './dates';
import { guessCategory } from './items';
import { readNumber, simpleNumber, wordKey } from './spokenNumbers';

export interface SpokenFields {
  name?: Found<string>;
  brand?: Found<string>;
  store?: Found<string>;
  /** 'YYYY-MM-DD', never after today */
  date?: Found<string>;
  /** Paise */
  total?: Found<number>;
  /** Length of the warranty */
  months?: Found<number>;
  /** Longer warranties on a part: "ten years on the compressor" */
  parts?: Found<{ part: string; months: number }[]>;
  model?: Found<string>;
  serial?: Found<string>;
  /** Where it is kept: "in the kitchen" */
  room?: Found<string>;
  /** 'YYYY-MM-DD', when it came on another day than it was bought */
  delivery?: Found<string>;
}

const set = (words: string) => new Set(words.split(/\s+/).map(wordKey));

const DAY = set('day days दिन din');
const WEEK = set('week weeks हफ्ते हफ़्ता हफ्ता सप्ताह hafte');
const MONTH = set('month months महीने महीना महीनों माह मंथ mahine');
const YEAR = set('year years yr yrs साल सालों वर्ष ईयर saal');
/** Sizes: "55 inch", "1.5 ton", "8 kg" belong to the name, never to the price */
const MEASURE = set(
  'inch inches इंच ton tonne tons टन litre litres liter liters लीटर kg kgs kilo kilos किलो gb जीबी tb watt watts वॉट वाट star स्टार mah mp cc door seater burner plate piece pieces pcs percent % cm mm feet foot',
);
/** Nobody bought it more than 75 years ago */
const MAX_MONTHS_AGO = 75 * 12;
const isDuration = (k: string) => DAY.has(k) || WEEK.has(k) || MONTH.has(k) || YEAR.has(k);
const isUnit = (k: string) => isDuration(k) || MEASURE.has(k);

const WARRANTY = set(
  'warranty warrantee warranties guarantee guaranty वारंटी वारन्टी वॉरंटी वारेंटी गारंटी गारन्टी guarantee',
);
const AGO = set('ago back earlier पहले pehle');
const LAST = set('last previous पिछले पिछली पिछला');
const TODAY = set('today आज aaj');
const YESTERDAY = set('yesterday कल kal');
const BEFORE_YESTERDAY = set('परसों परसो parso');
const CURRENCY = set('₹ rs rupee rupees inr रुपये रुपए रुपया रूपये रूपए रुपे रु rupaye rupay bucks');
const PRICE_BEFORE = set('for at cost costs costing price priced paid worth कीमत दाम');
const PRICE_AFTER = set('में mein का की ka ki');

/** Parts that have a warranty of their own */
const PARTS: readonly [string, string][] = [
  ['Compressor', 'compressor|कंप्रेसर|कम्प्रेसर|कंप्रेशर|कम्प्रेशर'],
  ['Motor', 'motor|मोटर'],
  ['Panel', 'panel|display panel|पैनल'],
  ['Battery', 'battery|बैटरी'],
  ['Magnetron', 'magnetron|मैग्नेट्रॉन'],
  ['Tank', 'tank|inner tank|टैंक|टंकी'],
  ['Heating element', 'heating element|हीटिंग एलिमेंट'],
  ['PCB', 'pcb|p c b|पीसीबी'],
  ['Condenser', 'condenser|कंडेंसर'],
  ['Burner', 'burners|बर्नर'],
  ['Engine', 'engine|इंजन'],
  ['Frame', 'frame|फ्रेम'],
];
const ROOMS: readonly [string, string][] = [
  ['Kitchen', 'kitchen|rasoi|किचन|रसोई|रसोईघर'],
  ['Living room', 'living room|drawing room|hall|लिविंग रूम|ड्राइंग रूम|हॉल|बैठक'],
  ['Bedroom', 'bedroom|bed room|बेडरूम|बेड रूम|शयनकक्ष'],
  ['Bathroom', 'bathroom|bath room|बाथरूम'],
  ['Balcony', 'balcony|बालकनी'],
  ['Dining room', 'dining room|डाइनिंग रूम'],
  ['Study', 'study room|स्टडी रूम'],
  ['Garage', 'garage|गैराज'],
  ['Office', 'office|ऑफिस|दफ्तर'],
  ['Store room', 'store room|storeroom|स्टोर रूम'],
];
const ON = set('on for of the its my पर की का के ka ki ke par');
const IN_ROOM = set('in the my our में mein');
const DELIVERED = set(
  'delivered delivery arrived installed installation डिलीवरी डिलिवरी डिलीवर इंस्टॉल',
);
const BOUGHT = set('bought purchased ordered got खरीदा खरीदी खरीदे लिया ली liya kharida');
const SERIAL = set('serial imei सीरियल आईएमईआई');
const MODEL = set('model मॉडल');
const NUMBER = set('number no num is code it नंबर नम्बर है कोड');
/** Said between the letters of a code */
const DASH = set('dash hyphen डैश');

const month = (n: number, words: string) => [...set(words)].map((w) => [w, n] as const);
const MONTHS = new Map([
  ...month(1, 'january jan जनवरी'),
  ...month(2, 'february feb फरवरी फ़रवरी'),
  ...month(3, 'march mar मार्च'),
  ...month(4, 'april apr अप्रैल'),
  ...month(5, 'may मई'),
  ...month(6, 'june jun जून'),
  ...month(7, 'july jul जुलाई'),
  ...month(8, 'august aug अगस्त'),
  ...month(9, 'september sep sept सितंबर सितम्बर'),
  ...month(10, 'october oct अक्टूबर अक्तूबर'),
  ...month(11, 'november nov नवंबर नवम्बर'),
  ...month(12, 'december dec दिसंबर दिसम्बर'),
]);
const WEEKDAYS = new Map(
  [
    'sunday रविवार इतवार',
    'monday सोमवार',
    'tuesday मंगलवार',
    'wednesday बुधवार',
    'thursday गुरुवार बृहस्पतिवार',
    'friday शुक्रवार',
    'saturday शनिवार',
  ].flatMap((w, n) => [...set(w)].map((k) => [k, n] as const)),
);

/** How known shops are said and heard */
const STORES: readonly [string, string][] = [
  ['Croma', 'croma|chroma|kroma|क्रोमा'],
  ['Reliance Digital', 'reliance digital|रिलायंस डिजिटल|reliance डिजिटल'],
  ['Vijay Sales', 'vijay sales|vijay sale|विजय सेल्स|विजय सेल'],
  ['Amazon', 'amazon|अमेज़न|अमेजॉन|एमेज़ॉन|अमेज़ॉन'],
  ['Flipkart', 'flipkart|flip kart|फ्लिपकार्ट|फ़्लिपकार्ट'],
  ['Myntra', 'myntra|मिंत्रा'],
  ['Nykaa', 'nykaa|नायका'],
  ['Tata CLiQ', 'tata cliq|tata click|टाटा क्लिक'],
  ['JioMart', 'jiomart|jio mart|जियोमार्ट|जियो मार्ट'],
  ['DMart', 'dmart|d mart|डीमार्ट|डी मार्ट'],
  ['Big Bazaar', 'big bazaar|big bazar|बिग बाज़ार'],
  ['Poorvika', 'poorvika'],
  ['Sangeetha', 'sangeetha'],
  ['Meesho', 'meesho|मीशो'],
  ['IKEA', 'ikea|आइकिया'],
  ['Pepperfry', 'pepperfry|pepper fry|पेपरफ्राई|पेपर फ्राई'],
  ['Urban Ladder', 'urban ladder|अर्बन लैडर'],
  ['Decathlon', 'decathlon|डेकाथलॉन'],
  ['Apple', 'apple store|एप्पल स्टोर'],
];
const HINDI_BRANDS: readonly [string, string][] = [
  ['Samsung', 'सैमसंग|सेमसंग'],
  ['Sony', 'सोनी'],
  ['LG', 'एलजी|एल जी|l g'],
  ['Whirlpool', 'व्हर्लपूल|वर्लपूल|व्हर्लपुल'],
  ['Voltas', 'वोल्टास'],
  ['Havells', 'हैवेल्स|हैवल्स'],
  ['Godrej', 'गोदरेज'],
  ['Bajaj', 'बजाज'],
  ['Philips', 'फिलिप्स'],
  ['Prestige', 'प्रेस्टीज'],
  ['Panasonic', 'पैनासोनिक'],
  ['Haier', 'हायर'],
  ['Daikin', 'डाइकिन'],
  ['Hitachi', 'हिताची'],
  ['Apple', 'एप्पल'],
  ['OnePlus', 'one plus|वनप्लस|वन प्लस'],
  ['Xiaomi', 'शाओमी'],
  ['Redmi', 'रेडमी'],
  ['Realme', 'रियलमी'],
  ['Vivo', 'वीवो'],
  ['Oppo', 'ओप्पो'],
  ['Dell', 'डेल'],
  ['HP', 'एचपी|h p'],
  ['Lenovo', 'लेनोवो'],
  ['Kent', 'केंट'],
  ['Usha', 'उषा'],
  ['Hero', 'हीरो'],
  ['Honda', 'होंडा'],
  ['Maruti Suzuki', 'मारुति सुजुकी|मारुति|maruti'],
  ['Hyundai', 'हुंडई|ह्युंडई'],
  ['Tata', 'टाटा'],
  ['Mahindra', 'महिंद्रा'],
];
const phrases = (rows: readonly [string, string][]) =>
  rows
    .flatMap(([name, said]) =>
      said.split('|').map((s) => [name, s.split(' ').map(wordKey)] as const),
    )
    .sort((a, b) => b[1].length - a[1].length); // "maruti suzuki" before "maruti"
const STORE_PHRASES = phrases(STORES);
const BRAND_PHRASES = phrases([
  ...HINDI_BRANDS,
  ...BRANDS.map((b): [string, string] => [b, b.toLowerCase().replace('-', ' ')]),
]);

/** Words to help the phone's recogniser with Indian shops and brands */
export const spokenHints: readonly string[] = [...STORES.map(([n]) => n), ...BRANDS].slice(0, 100);

const FROM = set('from');
const FROM_AFTER = set('से');
/** "my local shop": not a name */
const GENERIC_SHOP = set(
  'the a an my our local nearby near some shop store showroom market online दुकान शोरूम बाज़ार मार्केट ऑनलाइन पास की लोकल dukaan',
);
/** Words around the thing that are never part of its name */
const STOP = set(`
  i we my our me us he she they you it its is was are were has have had having this that these which who just
  delivered delivery arrived installation serial number model kept keep keeping put years year on
  also new tomorrow please add save note bought buy buying purchased purchase got get ordered order took taken gifted installed
  from for at on in with by of to and then so the a an around about only approximately cost costs costing
  price priced paid worth came comes coming date dated bill under having home house yes ok okay hi hello um uh
  मैंने मैने हमने मैं हम मेरे मेरा मेरी हमारा हमारी हमारे मुझे ने एक नया नई नए नये यह ये वह वो जो इस उस इसकी उसकी
  इसका जिसकी जिसका खरीदा खरीदी खरीदे खरीद लिया ली लिए लिये लाया लाई लाए था थी थे है हैं हूँ हुआ से में को पर तक
  के साथ और या तथा कीमत दाम मिला मिली मिले आया आई आए ऑर्डर आर्डर किया करो की का जोड़ो जोड़ें जोड़ दो सेव लगभग करीब
  सिर्फ केवल बिल तारीख घर भी तो जी हाँ वाली वाला वाले अपने अपना अपनी
  maine main humne mera meri liya li kharida kharidi hai tha thi ke saath aur naya nayi ek ko mein`);
/** Between a brand and its thing: "LG की वॉशिंग मशीन", "सैमसंग का फ्रिज" */
const JOINS = set('का की के ka ki ke');
const THINGS = set(`
  machine मशीन heater हीटर cooler कूलर fan पंखा पंखे geyser गीज़र iron प्रेस watch घड़ी headphones earphones earbuds
  speaker स्पीकर camera कैमरा printer प्रिंटर tablet टैबलेट monitor chimney चिमनी stove गैस dishwasher router vacuum
  trimmer cycle साइकिल mattress गद्दा almirah अलमारी पलंग कुर्सी मेज टेबल toaster juicer induction इंडक्शन freezer`);
const isThing = (k: string) => THINGS.has(k) || guessCategory(k) !== null;

interface Word {
  raw: string;
  key: string;
  used: boolean;
}

function split(text: string): Word[] {
  return (
    text
      .normalize('NFC')
      .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
      // "one and a half years"
      .replace(/\b(one|two|three|four|five|\d+) and a half\b/gi, (_, n: string) =>
        String(simpleNumber(n.toLowerCase())! + 0.5),
      )
      .replace(/₹/g, ' ₹ ')
      .replace(/\brs\.?(?=\s*\d)/gi, ' rs ')
      .replace(/(\d)\s*\/-/g, '$1 ')
      .replace(/(\d)-(?=\p{L})/gu, '$1 ') // "2-year"
      .replace(/(\d{2})k\b/gi, '$1 k') // "55k", but not "4K TV"
      .replace(/(\d)["”″]/g, '$1 inch')
      .split(/\s+/)
      .map((w) => w.replace(/^[\s"“”'‘’(,.;:!?।-]+|[\s"“”'‘’),.;:!?।-]+$/gu, ''))
      .filter(Boolean)
      .map((raw) => ({ raw, key: wordKey(raw), used: false }))
  );
}

const PART_PHRASES = phrases(PARTS);
const ROOM_PHRASES = phrases(ROOMS);

export function readSpoken(text: string, today: string): SpokenFields {
  const words = split(text);
  const keys = words.map((w) => w.key);
  const out: SpokenFields = {};
  const use = (from: number, to: number) => {
    for (let i = from; i < to; i++) words[i]!.used = true;
  };
  const free = (i: number) => i >= 0 && i < words.length && !words[i]!.used;
  const at = (i: number, phrase: readonly string[]) =>
    phrase.every((p, n) => keys[i + n] === p && free(i + n));
  const found = <T>(value: T, confidence: Confidence): Found<T> => ({ value, confidence });

  /** "2 years", "1 year 6 months", "a year", "साल भर" */
  function duration(i: number): { months: number; days: number; end: number } | null {
    let months = 0;
    let days = 0;
    let j = i;
    for (;;) {
      let n = readNumber(keys, j, isUnit);
      if (!n && (keys[j] === 'a' || keys[j] === 'an') && isDuration(keys[j + 1] ?? ''))
        n = { value: 1, end: j + 1 };
      if (!n && j === i && keys[j + 1] === wordKey('भर') && isDuration(keys[j]!)) {
        return { months: YEAR.has(keys[j]!) ? 12 : 1, days: 0, end: j + 2 };
      }
      const unit = n ? keys[n.end] : undefined;
      if (!n || !unit || !isDuration(unit)) break;
      if (YEAR.has(unit)) months += n.value * 12;
      else if (MONTH.has(unit)) months += n.value;
      else days += n.value * (WEEK.has(unit) ? 7 : 1);
      j = n.end + 1;
      if (keys[j] === 'and' || keys[j] === 'और') {
        const more = readNumber(keys, j + 1, isUnit);
        if (more && isDuration(keys[more.end] ?? '')) j++;
      }
    }
    return j === i ? null : { months, days, end: j };
  }

  // Model and serial number first: their digits are neither a price nor a year. A code is said in pieces
  // ("W M 12 34"), and ends at an ordinary word.
  const codeAfter = (i: number): { value: string; end: number } | null => {
    let j = i + 1;
    while (NUMBER.has(keys[j] ?? '')) j++;
    let value = '';
    for (; free(j) && value.length < 40; j++) {
      const { raw, key } = words[j]!;
      if (DASH.has(key) && value) {
        value += '-';
        continue;
      }
      const digits = /\d/.test(raw) && /^[\p{L}\d/.-]+$/u.test(raw);
      // Letters one by one, or all capitals, but not a small word: "a", "in"
      const letters = /^[A-Z]{1,6}$/.test(raw) || (/^[a-z]$/i.test(raw) && key !== 'a');
      if (!digits && !letters) break;
      if (digits && (CURRENCY.has(keys[j + 1] ?? '') || isUnit(keys[j + 1] ?? ''))) break;
      value += raw.toUpperCase();
    }
    value = value.replace(/^-+|-+$/g, '');
    return /\d/.test(value) && value.length >= 3 ? { value, end: j } : null;
  };
  for (let i = 0; i < words.length; i++) {
    const field = SERIAL.has(keys[i]!) ? 'serial' : MODEL.has(keys[i]!) ? 'model' : null;
    if (!field || out[field] || !free(i)) continue;
    const code = codeAfter(i);
    if (!code) continue;
    out[field] = found(code.value, 'low'); // letters are easily misheard
    use(i, code.end);
  }

  // Warranty: the length nearest to the word "warranty" ("2 years warranty", "warranty of 2 years")
  const spans: { start: number; end: number; months: number; days: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    const d = duration(i);
    if (!d) continue;
    spans.push({ start: i, ...d });
    i = d.end - 1;
  }
  const isAgo = (end: number) => AGO.has(keys[end] ?? '');

  // On a part, before the thing's own: "10 years on the compressor", "compressor warranty 10 years",
  // "कंप्रेसर पर 10 साल". Only with a warranty in the sentence.
  const parts: { part: string; months: number }[] = [];
  if (keys.some((k) => WARRANTY.has(k)))
    for (let i = 0; i < words.length; i++) {
      const hit = PART_PHRASES.find(([, p]) => at(i, p));
      if (!hit) continue;
      const end = i + hit[1].length;
      const link = (from: number, to: number) =>
        to >= from &&
        to - from <= 4 &&
        keys.slice(from, to).every((k) => ON.has(k) || WARRANTY.has(k));
      const usable = spans.filter(
        (s) => free(s.start) && !isAgo(s.end) && !s.days && Number.isInteger(s.months),
      );
      const before = usable.find((s) => link(s.end, i) && s.end < i);
      const after = usable.find((s) => link(end, s.start));
      // "10 years on the compressor", but in "1 year warranty, compressor 10 years" the length follows
      const joined = ON.has(keys[i - 1] ?? '');
      const near = joined ? (before ?? after) : (after ?? before);
      if (!near || near.months < 1 || near.months > 600) continue;
      const [from, to] = near === before ? [near.start, end] : [i, near.end];
      // The word "warranty" stays for the thing's own length, when that is beside it
      for (let j = from; j < to; j++) if (!WARRANTY.has(keys[j]!)) use(j, j + 1);
      if (!parts.some((p) => p.part === hit[0])) parts.push({ part: hit[0], months: near.months });
    }
  if (parts.length) out.parts = found(parts, 'low');

  keys.forEach((k, w) => {
    if (!WARRANTY.has(k)) return;
    const gap = (s: (typeof spans)[number]) => (s.end <= w ? w - s.end : s.start - w);
    const near = spans
      .filter((s) => free(s.start) && !isAgo(s.end) && gap(s) >= 0 && gap(s) <= 4)
      .sort((a, b) => gap(a) - gap(b))[0];
    use(w, w + 1);
    if (!near) return;
    use(near.start, near.end);
    const months = near.months;
    // The first warranty said is the thing's own; "10 years on the compressor" comes after
    if (!out.months && Number.isInteger(months) && months >= 1 && months <= 600 && !near.days) {
      out.months = found(months, 'high');
    }
  });

  // Day
  /** "bought yesterday, delivered today": which of the two is nearer before the day */
  const boughtNear = (i: number) => {
    const last = (words: ReadonlySet<string>) =>
      keys.slice(0, i).reduce((at, k, n) => (words.has(k) ? n : at), -1);
    return last(BOUGHT) > last(DELIVERED) && i - last(BOUGHT) <= 3;
  };
  const setDate = (date: string, confidence: Confidence, from: number, to: number) => {
    use(from, to);
    if (date > today) return;
    const near = [...keys.slice(Math.max(0, from - 3), from), ...keys.slice(to, to + 3)];
    if (near.some((k) => DELIVERED.has(k)) && !boughtNear(from)) {
      out.delivery ??= found(date, confidence);
    } else if (!out.date) out.date = found(date, confidence);
  };
  for (const s of spans) {
    if (!free(s.start) || !isAgo(s.end) || !Number.isInteger(s.months)) continue;
    if (s.months > MAX_MONTHS_AGO || s.days > MAX_MONTHS_AGO * 30) {
      use(s.start, s.end + 1); // misheard: "3000 years ago"
      continue;
    }
    const whole = addDays(addMonths(today, -s.months), -Math.round(s.days));
    // "3 months ago" is seldom to the day
    setDate(whole, s.months || s.days >= 7 ? 'low' : 'high', s.start, s.end + 1);
  }
  for (let i = 0; i < words.length; i++) {
    if (!free(i)) continue;
    const k = keys[i]!;
    const next = keys[i + 1] ?? '';
    if (TODAY.has(k)) setDate(today, 'high', i, i + 1);
    else if (at(i, ['day', 'before', 'yesterday'])) setDate(addDays(today, -2), 'high', i, i + 3);
    else if (YESTERDAY.has(k)) setDate(addDays(today, -1), 'high', i, i + 1);
    else if (BEFORE_YESTERDAY.has(k)) setDate(addDays(today, -2), 'high', i, i + 1);
    else if (LAST.has(k) && WEEK.has(next)) setDate(addDays(today, -7), 'low', i, i + 2);
    else if (LAST.has(k) && MONTH.has(next)) setDate(addMonths(today, -1), 'low', i, i + 2);
    else if (LAST.has(k) && YEAR.has(next)) setDate(addMonths(today, -12), 'low', i, i + 2);
    else if (WEEKDAYS.has(k) || (LAST.has(k) && WEEKDAYS.has(next))) {
      const last = LAST.has(k);
      const want = WEEKDAYS.get(last ? next : k)!;
      const back = (new Date(`${today}T12:00:00Z`).getUTCDay() - want + 7) % 7;
      setDate(addDays(today, -(back || (last ? 7 : 0))), 'high', i, i + (last ? 2 : 1));
    } else if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(k)) {
      const [d, m, y] = k.split(/[/.-]/).map(Number) as [number, number, number];
      const date = calendarDate(y < 100 ? y + 2000 : y, m, d);
      if (date) setDate(date, 'high', i, i + 1);
    } else if (MONTHS.has(k)) {
      // "28 November 2026", "28th of November", "November 28"; the year is the latest that fits
      const dayOf = (j: number) => {
        const n = free(j) ? Number(/^(\d{1,2})(?:st|nd|rd|th)?$/.exec(keys[j]!)?.[1]) : NaN;
        const said = free(j) && Number.isNaN(n) ? readNumber([keys[j]!], 0)?.value : n;
        return said && said >= 1 && said <= 31 ? said : null;
      };
      const before = keys[i - 1] === 'of' ? i - 2 : i - 1;
      const first = dayOf(before);
      const day = first ?? dayOf(i + 1);
      if (!day) continue; // "may", "march", or a month with no day
      const start = first ? before : i;
      let end = first ? i + 1 : i + 2;
      let year = Number(today.slice(0, 4));
      const said = free(end) && /^(19|20)\d{2}$/.test(keys[end]!) ? Number(keys[end]) : null;
      if (said) {
        year = said;
        end++;
      }
      let date = calendarDate(year, MONTHS.get(k)!, day);
      if (date && !said && date > today) date = calendarDate(year - 1, MONTHS.get(k)!, day);
      if (date) setDate(date, 'high', start, end);
    }
  }

  // Price: a number with "₹" or "rupees"; else after "for", before "में"; else a lone large number
  let best: { strength: number; value: number; start: number; end: number } | null = null;
  for (let i = 0; i < words.length; i++) {
    if (!free(i)) continue;
    const n = readNumber(keys, i, isUnit);
    if (!n) continue;
    let stop = n.end;
    for (let j = i; j < n.end; j++) if (!free(j)) stop = -1;
    const after = keys[n.end] ?? '';
    if (stop < 0 || isUnit(after)) {
      i = n.end - 1;
      continue;
    }
    const marked = CURRENCY.has(keys[i - 1] ?? '') || CURRENCY.has(after);
    const strength = marked
      ? 3
      : n.value >= 100 && (PRICE_BEFORE.has(keys[i - 1] ?? '') || PRICE_AFTER.has(after))
        ? 2
        : n.value >= 1000 && !/^(19|20)\d{2}$/.test(keys[i]!)
          ? 1
          : 0;
    if (strength && n.value >= 1 && n.value <= 1e9) {
      if (!best || strength > best.strength || (strength === best.strength && n.value > best.value))
        best = { strength, value: n.value, start: i, end: n.end };
    }
    i = n.end - 1;
  }
  if (best) {
    use(best.start, best.end);
    out.total = found(Math.round(best.value * 100), best.strength === 1 ? 'low' : 'high');
  }
  words.forEach((w) => CURRENCY.has(w.key) && (w.used = true));

  // Room: "in the kitchen", "किचन में", "for my bedroom"; without such a word it may be part of a name
  for (let i = 0; i < words.length && !out.room; i++) {
    const hit = ROOM_PHRASES.find(([, p]) => at(i, p));
    if (!hit) continue;
    const end = i + hit[1].length;
    const inIt =
      IN_ROOM.has(keys[i - 1] ?? '') ||
      IN_ROOM.has(keys[end] ?? '') ||
      (keys[i - 1] === 'for' && !isThing(keys[end] ?? ''));
    if (!inIt) continue;
    out.room = found(hit[0], 'low');
    use(i, end);
  }

  // Shop: one everybody knows, else what follows "from" or comes before "से"
  for (let i = 0; i < words.length && !out.store; i++) {
    const hit = STORE_PHRASES.find(([, p]) => at(i, p));
    if (hit) {
      out.store = found(hit[0], 'high');
      use(i, i + hit[1].length);
    }
  }
  if (!out.store) {
    const ends = (i: number) => !free(i) || (STOP.has(keys[i]!) && !GENERIC_SHOP.has(keys[i]!));
    for (let i = 0; i < words.length && !out.store; i++) {
      let from = i + 1;
      let to = i + 1;
      if (FROM.has(keys[i]!) && free(i)) {
        while (to - from < 5 && !ends(to)) to++;
      } else if ((FROM_AFTER.has(keys[i]!) || words[i]!.raw === 'se') && free(i)) {
        from = to = i;
        // Back to the start of the shop's name, but not into the thing that was bought
        while (to - from < 4 && !ends(from - 1) && !isThing(keys[from - 1]!)) from--;
      } else continue;
      while (from < to && GENERIC_SHOP.has(keys[from]!) && !/^\p{Lu}/u.test(words[from]!.raw))
        use(from, ++from);
      const name = words.slice(from, to);
      if (!name.length) continue;
      if (name.some((w) => !GENERIC_SHOP.has(w.key))) {
        out.store = found(name.map((w) => w.raw).join(' '), 'low');
      }
      use(from, to);
    }
  }

  // The thing: runs of words not used yet, broken at words like "bought" and "with"
  const runs: number[][] = [[]];
  for (let i = 0; i < words.length; i++) {
    const last = runs.at(-1)!;
    if (free(i) && !STOP.has(keys[i]!) && words[i]!.raw !== 'se') last.push(i);
    else if (
      JOINS.has(keys[i]!) &&
      last.at(-1) === i - 1 &&
      free(i + 1) &&
      !STOP.has(keys[i + 1]!) &&
      !isThing(keys[i - 1]!)
    )
      continue; // "LG की वॉशिंग मशीन" is one name, without the की
    else runs.push([]);
  }
  const brandIn = (run: number[]) =>
    BRAND_PHRASES.find(([, p]) =>
      run.some((_, n) => p.every((w, m) => run[n + m] !== undefined && keys[run[n + m]!] === w)),
    )?.[0];
  const score = (run: number[]) =>
    (run.some((i) => isThing(keys[i]!)) ? 2 : 0) + (brandIn(run) ? 1 : 0);
  const named = runs
    .filter((r) => r.some((i) => /\p{L}/u.test(words[i]!.raw)))
    .sort((a, b) => score(b) - score(a))[0]; // the first of the best: sort keeps the order
  const brand = (named && brandIn(named)) ?? runs.map(brandIn).find(Boolean);
  if (brand) out.brand = found(brand, 'low');
  if (named) {
    const name = named
      .map((i) => nice(words[i]!))
      .join(' ')
      .slice(0, 120);
    // "fridge" -> "Fridge", but "iPhone 15" stays
    const first = /^\p{Ll}+(?=\s|$)/u.test(name) ? name.charAt(0).toUpperCase() : name.charAt(0);
    out.name = found(first + name.slice(1), score(named) ? 'high' : 'low');
  }
  return out;
}

/** Recognisers often write names in small letters: "sony tv" */
const CAPITALS = set('tv ac lg hp ro led lcd ssd gb kg ifb jbl tvs');
function nice(w: Word): string {
  if (w.key === 'iphone') return 'iPhone';
  if (CAPITALS.has(w.key)) return w.key === 'kg' ? 'kg' : w.key.toUpperCase();
  return (
    BRANDS.find((b) => b.toLowerCase() === w.key) ??
    // A model ("iPhone", "WH1000") keeps its own letters
    w.raw
  );
}

function calendarDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}
