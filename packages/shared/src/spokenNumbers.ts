// Numbers as people say them in English, Hindi and a mix: "54,990", "fifty four thousand nine hundred
// ninety", "54 हज़ार 990", "डेढ़ लाख", "साढ़े पाँच हज़ार"

/** Lower case, with Hindi spelling differences removed (ज़/ज, ँ/ं), for comparing words */
export const wordKey = (s: string) =>
  s
    .normalize('NFC')
    .replace(/\u093c/g, '')
    .replace(/\u0901/g, '\u0902')
    .toLowerCase();

const keyed = <T>(rows: readonly (readonly [string, T])[]) =>
  new Map(rows.flatMap(([words, v]) => words.split(' ').map((w) => [wordKey(w), v] as const)));

// Index = value; spellings split by /
const HINDI =
  'शून्य एक दो तीन चार पाँच/पांच छह/छः/छे/छ सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह/अट्ठारह उन्नीस बीस इक्कीस बाईस/बाइस तेईस/तेइस चौबीस पच्चीस छब्बीस सत्ताईस/सत्ताइस अट्ठाईस/अठाईस/अट्ठाइस उनतीस/उन्तीस तीस इकतीस/इकत्तीस बत्तीस तैंतीस/तेंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस/उन्तालीस चालीस इकतालीस बयालीस/बियालीस तैंतालीस/तेतालीस चौवालीस/चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास/उन्चास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन/अठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी/उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी/अठासी नवासी नब्बे/नब्बै इक्यानवे/इक्यानबे बानवे/बानबे तिरानवे/तिरानबे चौरानवे/चौरानबे पचानवे/पंचानवे/पचानबे छियानवे/छियानबे सत्तानवे/सत्तानबे अट्ठानवे/अठानवे/अट्ठानबे निन्यानवे/निन्यानबे';
const ENGLISH =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen';

/** Words for a whole number under 100 */
const SMALL = new Map<string, number>([
  ...HINDI.split(' ').flatMap((s, n) => s.split('/').map((w) => [wordKey(w), n] as const)),
  ...ENGLISH.split(' ').map((w, n) => [w, n] as const),
]);
const TENS = keyed([
  ['twenty', 20],
  ['thirty', 30],
  ['forty fourty', 40],
  ['fifty', 50],
  ['sixty', 60],
  ['seventy', 70],
  ['eighty', 80],
  ['ninety', 90],
]);
const HUNDRED = new Set(['hundred', 'सौ', 'sau'].map(wordKey));
const SCALE = keyed([
  ['thousand thousands k हज़ार हजार hazaar hazar', 1e3],
  ['lakh lakhs lac lacs लाख', 1e5],
  ['crore crores करोड़', 1e7],
]);
const ONE_AND_A_HALF = wordKey('डेढ़');
const TWO_AND_A_HALF = wordKey('ढाई');
/** Said before a number (or a scale): सवा दो = 2¼, साढ़े पाँच = 5½, पौने दो = 1¾ */
const QUARTERS = keyed([
  ['सवा', 0.25],
  ['साढ़े साढे', 0.5],
  ['पौने', -0.25],
]);
const AND = new Set(['and', 'और']);
const DIGITS = /^(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/;

/** One plain number in a single word, or null */
export function simpleNumber(key: string): number | null {
  if (DIGITS.test(key)) return Number(key.replaceAll(',', ''));
  return SMALL.get(key) ?? TENS.get(key) ?? null;
}

/**
 * The number starting at word `i`, and where it ends (exclusive). `isUnit` says a word counts the
 * number before it ("year", "inch"): in "55 thousand 2 year" the 2 belongs to the years.
 */
export function readNumber(
  keys: readonly string[],
  i: number,
  isUnit: (key: string) => boolean = () => false,
): { value: number; end: number } | null {
  let total = 0;
  let cur: number | null = null;
  let lastScale = Infinity;
  /** Just after "hundred", "thousand" or "lakh", when smaller numbers may follow */
  let open = false;
  let j = i;
  for (; j < keys.length; j++) {
    let key = keys[j]!;
    if (open && AND.has(key) && keys[j + 1] !== undefined && simpleNumber(keys[j + 1]!) !== null) {
      if (isUnit(keys[j + 2] ?? '')) break;
      key = keys[++j]!;
    }
    const n = simpleNumber(key);
    if (n !== null) {
      if (open && isUnit(keys[j + 1] ?? '')) break;
      if (cur === null) cur = n;
      else if (open && cur >= 100 && n < 100) cur += n;
      // "fifty four"
      else if (!open && TENS.has(keys[j - 1] ?? '') && n > 0 && n < 10 && SMALL.has(key)) cur += n;
      else break;
      open = false;
      continue;
    }
    if (cur === null && (key === ONE_AND_A_HALF || key === TWO_AND_A_HALF)) {
      cur = key === ONE_AND_A_HALF ? 1.5 : 2.5;
      open = false;
      continue;
    }
    const quarter: number | undefined = cur === null ? QUARTERS.get(key) : undefined;
    if (quarter !== undefined) {
      const next = simpleNumber(keys[j + 1] ?? '');
      if (next !== null) j++;
      else if (!SCALE.has(keys[j + 1] ?? '') && !HUNDRED.has(keys[j + 1] ?? '')) break;
      cur = (next ?? 1) + quarter;
      open = false;
      continue;
    }
    if (HUNDRED.has(key) && (cur === null || cur < 100)) {
      cur = (cur ?? 1) * 100;
      open = true;
      continue;
    }
    const scale = SCALE.get(key);
    if (scale && scale < lastScale && (cur !== null || j === i)) {
      total += (cur ?? 1) * scale;
      cur = null;
      lastScale = scale;
      open = true;
      continue;
    }
    break;
  }
  return j === i ? null : { value: total + (cur ?? 0), end: j };
}
