// The words of a pushed reminder. The phone writes its own (apps/mobile/src/reminders/plan.ts); these
// must say the same, so they are copied from packages/shared/i18n and tests/reminders_test.ts checks
// that they still match. (Functions are deployed without the rest of the repository.)
export type Lang = 'en' | 'hi';

const en = {
  'coverage.warranty': '{{name}} warranty',
  'coverage.extended_warranty': '{{name}} extended warranty',
  'coverage.amc': '{{name}} AMC',
  'coverage.insurance': '{{name}} insurance',
  'coverage.return_window': '{{name}} return window',
  'coverage.part_warranty': '{{name}} part warranty',
  partWarranty: '{{name}} {{part}} warranty',
  endsToday: 'ends today',
  endsTomorrow: 'ends tomorrow',
  endsInDays_one: 'ends in {{count}} day',
  endsInDays_other: 'ends in {{count}} days',
  returnClosesToday: 'Return window closes today',
  returnClosesTomorrow: 'Return window closes tomorrow',
  returnClosesInDays_one: 'Return window closes in {{count}} day',
  returnClosesInDays_other: 'Return window closes in {{count}} days',
  renewsToday: 'is due today',
  renewsTomorrow: 'renews tomorrow',
  renewsInDays_one: 'renews in {{count}} day',
  renewsInDays_other: 'renews in {{count}} days',
  dueToday: 'is due today',
  dueTomorrow: 'is due tomorrow',
  dueInDays_one: 'is due in {{count}} day',
  dueInDays_other: 'is due in {{count}} days',
  expiresToday: 'expires today',
  expiresTomorrow: 'expires tomorrow',
  expiresInDays_one: 'expires in {{count}} day',
  expiresInDays_other: 'expires in {{count}} days',
  coverageBody: 'Covered until {{date}}. Tap to see the item.',
  returnBody: 'Last day to return: {{date}}.',
  renewalTap: 'Tap to renew or snooze.',
  newBill: 'New bill to review',
  newBills: '{{count}} new bills to review',
  newBillBody: '{{title}}. Tap to check and save it.',
  newBillNoTitle: 'Tap to check and save it.',
};
export type Key = keyof typeof en;
export const words: Record<Lang, Record<Key, string>> = {
  en,
  hi: {
    'coverage.warranty': '{{name}} की वारंटी',
    'coverage.extended_warranty': '{{name}} की एक्सटेंडेड वारंटी',
    'coverage.amc': '{{name}} का AMC',
    'coverage.insurance': '{{name}} का बीमा',
    'coverage.return_window': '{{name}} की वापसी अवधि',
    'coverage.part_warranty': '{{name}} के पार्ट की वारंटी',
    partWarranty: '{{name}} के {{part}} की वारंटी',
    endsToday: 'आज ख़त्म हो रही है',
    endsTomorrow: 'कल ख़त्म होगी',
    endsInDays_one: '{{count}} दिन में ख़त्म होगी',
    endsInDays_other: '{{count}} दिन में ख़त्म होगी',
    returnClosesToday: 'वापसी का आख़िरी दिन आज',
    returnClosesTomorrow: 'वापसी का आख़िरी दिन कल',
    returnClosesInDays_one: 'वापसी {{count}} दिन में बंद',
    returnClosesInDays_other: 'वापसी {{count}} दिन में बंद',
    renewsToday: 'आज देय है',
    renewsTomorrow: 'कल रिन्यू होना है',
    renewsInDays_one: '{{count}} दिन में रिन्यू होना है',
    renewsInDays_other: '{{count}} दिन में रिन्यू होना है',
    dueToday: 'आज देय है',
    dueTomorrow: 'कल देय है',
    dueInDays_one: '{{count}} दिन में देय है',
    dueInDays_other: '{{count}} दिन में देय है',
    expiresToday: 'आज ख़त्म हो रहा है',
    expiresTomorrow: 'कल ख़त्म होगा',
    expiresInDays_one: '{{count}} दिन में ख़त्म होगा',
    expiresInDays_other: '{{count}} दिन में ख़त्म होगा',
    coverageBody: '{{date}} तक कवर। चीज़ देखने के लिए टैप करें।',
    returnBody: 'वापसी का आख़िरी दिन: {{date}}।',
    renewalTap: 'रिन्यू करने या बाद में याद दिलाने के लिए टैप करें।',
    newBill: 'नया बिल देखना है',
    newBills: '{{count}} नए बिल देखने हैं',
    newBillBody: '{{title}}। जाँचने और सेव करने के लिए टैप करें।',
    newBillNoTitle: 'जाँचने और सेव करने के लिए टैप करें।',
  },
};

export const say = (lang: Lang, key: Key, values: Record<string, string | number> = {}) =>
  words[lang][key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(values[k] ?? ''));

type Verb = 'ends' | 'returnCloses' | 'renews' | 'due' | 'expires';
function when(lang: Lang, verb: Verb, days: number): string {
  if (days <= 0) return say(lang, `${verb}Today`);
  if (days === 1) return say(lang, `${verb}Tomorrow`);
  return say(lang, `${verb}InDays_other`, { count: days });
}

const MONTHS: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नवं', 'दिसं'],
};
/** '2026-12-16' -> '16 Dec 2026' */
/**
 * An extra-private thing's words are only on the person's phones: the server has the placeholder
 * (20261221120000_extra_private.sql), which messages show as a plain name in the reader's language.
 */
export const PRIVATE_PLACEHOLDER = 'Extra private';
export function shownName<T extends string | null>(name: T, lang: Lang): T | string {
  if (name !== PRIVATE_PLACEHOLDER) return name;
  return lang === 'hi' ? 'अतिरिक्त निजी चीज़' : 'Extra private thing';
}

export function dateText(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTHS[lang][m - 1]} ${y}`;
}
/** 3299000 -> '₹32,990' */
export const moneyText = (paise: number) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: paise % 100 ? 2 : 0, minimumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100)}`;

/** A row of claim_due_reminders */
export interface DueReminder {
  reminder: string;
  token: string;
  lang: Lang;
  source: 'coverages' | 'renewals';
  source_id: string;
  kind: string;
  /** The item, or the renewal's title */
  name: string;
  /** The part covered, or the renewal's item */
  part: string | null;
  item_id: string | null;
  due_on: string;
  offset_days: number;
  amount_paise: number | null;
  provider: string | null;
}

export function reminderText(r: DueReminder): { title: string; body: string; url: string } {
  const { lang, offset_days: days } = r;
  const name = shownName(r.name, lang);
  const part = r.part && shownName(r.part, lang);
  const date = dateText(r.due_on, lang);
  if (r.source === 'coverages') {
    const url = `/items/${r.item_id}`;
    if (r.kind === 'return_window') {
      return {
        title: `${when(lang, 'returnCloses', days)} · ${name}`,
        body: say(lang, 'returnBody', { date }),
        url,
      };
    }
    const what =
      r.kind === 'part_warranty' && part
        ? say(lang, 'partWarranty', { name, part })
        : say(lang, `coverage.${r.kind}` as Key, { name });
    return {
      title: `${what} ${when(lang, 'ends', days)}`,
      body: say(lang, 'coverageBody', { date }),
      url,
    };
  }
  const verb: Verb =
    r.kind === 'id_document'
      ? 'expires'
      : r.kind === 'servicing' || r.kind === 'other'
        ? 'due'
        : 'renews';
  const detail = [part, r.provider, r.amount_paise !== null ? moneyText(r.amount_paise) : null]
    .filter(Boolean)
    .join(' · ');
  const tap = say(lang, 'renewalTap');
  return {
    title: `${name} ${when(lang, verb, days)}`,
    body: detail ? `${detail}. ${tap}` : tap,
    url: `/renewals/${r.source_id}`,
  };
}
