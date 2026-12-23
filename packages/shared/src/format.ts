// Dates and money as the designs show them (06_DESIGN_DOC.md section 8): "27 Nov 2028",
// "27 नवं 2028", "₹4,82,300". Latin digits in both languages. Written by hand rather than with Intl,
// so every phone shows the same text whatever its Intl data.
import type { Language } from './i18n';

const MONTHS: Record<Language, readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  // From the Hindi designs; मई, जून, जुला, सित and अक्टू follow the same pattern
  hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नवं', 'दिसं'],
};

/** '2028-11-27' -> '27 Nov 2028' (en) or '27 नवं 2028' (hi) */
export function formatDate(date: string, language: Language): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) throw new Error(`Expected a date as YYYY-MM-DD, got "${date}"`);
  const month = MONTHS[language][Number(m[2]) - 1];
  if (!month) throw new Error(`Not a real month: "${date}"`);
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/** Indian digit grouping: 482300 -> '4,82,300' */
export function groupIndian(n: number): string {
  const s = String(Math.trunc(Math.abs(n)));
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (n < 0 ? '-' : '') + (rest ? `${rest},${last3}` : last3);
}

/** Paise -> '₹32,990', or '₹32,990.50' when there are paise. Money is always integer paise (05_TECH_STACK.md section 7). */
export function formatMoney(paise: number): string {
  if (!Number.isInteger(paise)) throw new Error('Money must be whole paise');
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const rupees = groupIndian(Math.floor(abs / 100));
  const p = abs % 100;
  return `${sign}₹${rupees}${p ? `.${String(p).padStart(2, '0')}` : ''}`;
}

/** ₹10 crore: more than anything a home has a bill for, so it is a slip of the finger */
const MOST_PAISE = 10_00_00_000 * 100;

/**
 * What someone typed as a price -> paise, or null if it isn't a price. Accepts '3499', '3,499',
 * '₹3,499', '3499.5' and '1,23,456.78'; rejects negatives, more than 2 decimal places and more than ₹10 crore.
 */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole = '0', frac = ''] = clean.split('.');
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return paise <= MOST_PAISE ? paise : null;
}

/** '09:00' -> '9:00 am' or 'सुबह 9:00', '21:00' -> '9:00 pm' or 'रात 9:00' (Designs/Settings - Reminders) */
export function formatTime(hhmm: string, language: Language): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) throw new Error(`Expected a time as HH:MM, got "${hhmm}"`);
  const h = Number(m[1]);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (language === 'hi') {
    const part = h < 4 || h >= 20 ? 'रात' : h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : 'शाम';
    return `${part} ${h12}:${m[2]}`;
  }
  return `${h12}:${m[2]} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * 'Amit Garg' -> 'AG', 'श्रीमती गर्ग' -> 'श्री'. Hindi names give one whole letter, with its vowel sign and
 * joined letters: bare letters side by side can spell a word, and a rude one.
 */
export function initials(name: string): string {
  const words = name.split(/[\s._-]+/).filter((w) => /^\p{L}/u.test(w));
  const picked = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  const letters = picked.map((w) =>
    /^\p{L}(?:\p{M}*\u094D\p{L})*\p{M}*/u.exec(w)![0].toUpperCase(),
  );
  return /^\p{Script=Latin}+$/u.test(letters.join('')) ? letters.join('') : (letters[0] ?? '');
}
