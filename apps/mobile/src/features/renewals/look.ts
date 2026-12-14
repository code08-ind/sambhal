// How a renewal looks: its icon, the status chip, the date pill and how it repeats.
import { type CoverageStatus, formatDate, type Repeat, type RenewalKind } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import {
  BookUser,
  CalendarPlus,
  Car,
  Droplets,
  Gauge,
  HeartPulse,
  IdCard,
  type LucideIcon,
  Repeat as RepeatIcon,
  Shield,
  Tv,
  Wrench,
} from '@/ui/icons';
import type { RenewalNow } from './model';

export const kindIcon: Record<RenewalKind, LucideIcon> = {
  vehicle_insurance: Car,
  puc: Gauge,
  health_insurance: HeartPulse,
  servicing: Wrench,
  amc: Shield,
  subscription: RepeatIcon,
  id_document: IdCard,
  other: CalendarPlus,
};

// A few names say more than the kind (the designs: RO purifier service, Netflix, Passport)
const byTitle: readonly [RegExp, LucideIcon][] = [
  [/purifier|\bro\b|प्यूरीफायर/i, Droplets],
  [/netflix|prime|hotstar|jiocinema|youtube|\btv\b|dth|tata play|टीवी/i, Tv],
  [/passport|पासपोर्ट/i, BookUser],
];

export function renewalIcon(r: Pick<RenewalNow, 'kind' | 'title'>): LucideIcon {
  return byTitle.find(([re]) => re.test(r.title))?.[1] ?? kindIcon[r.kind];
}

/** "monthly", "every 6 months", "every year", "one time" */
export function repeatText(repeat: Repeat | null, t: TFunction): string {
  if (!repeat) return t('repeat.oneTime');
  const key =
    repeat.unit === 'day' ? 'everyDay' : repeat.unit === 'month' ? 'everyMonth' : 'everyYear';
  return t(`repeat.${key}`, { count: repeat.every });
}

export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Kinds with a hard deadline get a chip even when far off; services and subscriptions only when late */
const quietKinds: readonly RenewalKind[] = ['servicing', 'subscription'];

/** The chip on a card (Designs/Renewals): "in 11 days", "42 days", "expires 3 Feb 2031", "3 days late" */
export function renewalChip(
  r: RenewalNow,
  t: TFunction,
  language: Language,
): { status: CoverageStatus; label: string } | null {
  if (r.state === 'done') return null;
  if (r.state === 'overdue')
    return { status: 'expired', label: t('renewals.late', { count: -r.daysLeft }) };
  if (quietKinds.includes(r.kind)) return null;
  if (r.daysLeft === 0) return { status: 'expiring', label: t('renewals.dueToday') };
  if (r.state === 'due')
    return { status: 'expiring', label: t('renewals.inDays', { count: r.daysLeft }) };
  if (r.kind === 'id_document' || r.daysLeft > 90) {
    return {
      status: 'covered',
      label: t('renewals.expires', { date: formatDate(r.due_on, language) }),
    };
  }
  return { status: 'covered', label: t('renewals.days', { count: r.daysLeft }) };
}

/** The date pill: "16 Dec" this year and next, "Feb 2031" further off */
export function datePill(due: string, today: string, language: Language): string {
  const full = formatDate(due, language); // "16 Dec 2026"
  const [day, month, year] = full.split(' ') as [string, string, string];
  const thisYear = Number(today.slice(0, 4));
  return Number(year) <= thisYear + 1 ? `${day} ${month}` : `${month} ${year}`;
}

/** Second line on a card: "Honda City · ACKO", "Kent · every 6 months", "monthly" */
export function renewalSubtitle(r: RenewalNow, t: TFunction): string {
  const who = [r.itemName, r.provider].filter(Boolean) as string[];
  const showRepeat = r.repeat && (quietKinds.includes(r.kind) || who.length < 2);
  return [...who, showRepeat ? repeatText(r.repeat, t) : null].filter(Boolean).join(' · ');
}

/** Month heading: "December 2026" (en) / "दिसंबर 2026" (hi) */
const MONTHS: Record<Language, readonly string[]> = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  hi: [
    'जनवरी',
    'फ़रवरी',
    'मार्च',
    'अप्रैल',
    'मई',
    'जून',
    'जुलाई',
    'अगस्त',
    'सितंबर',
    'अक्टूबर',
    'नवंबर',
    'दिसंबर',
  ],
};
export function monthHeading(key: string, language: Language): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  return `${MONTHS[language][m - 1]} ${y}`;
}
