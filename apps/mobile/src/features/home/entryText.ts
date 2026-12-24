// How an agenda entry reads on Home and Calendar: title, second line and icon.
import type { TFunction } from 'i18next';
import { itemIcon } from '@/features/items/look';
import { renewalIcon, renewalSubtitle } from '@/features/renewals/look';
import { renewalVerb } from '@/features/renewals/model';
import type { LucideIcon } from '@/ui/icons';
import type { AgendaEntry } from './agenda';

/** On two lines there must be room for how many days are left, so a long name gives way, not the days */
const short = (name: string) => {
  if (name.length <= 24) return name;
  const cut = name.slice(0, 23);
  const space = cut.lastIndexOf(' ');
  return `${(space > 12 ? cut.slice(0, space) : cut).trimEnd()}…`;
};

/** "Return window closes today", "LG Washing Machine warranty ends in 20 days", "Car insurance renews in 11 days" */
export function attentionTitle(e: AgendaEntry, t: TFunction): string {
  if (e.renewal) {
    const title = short(e.renewal.title);
    if (e.daysLeft < 0) return t('home.renewalLate', { title, count: -e.daysLeft });
    if (e.daysLeft === 0) return t('home.renewsToday', { title });
    return t(`home.${renewalVerb(e.renewal.kind)}In`, { title, count: e.daysLeft });
  }
  if (e.kind === 'return') {
    return e.daysLeft === 0 ? t('home.returnToday') : t('home.returnInDays', { count: e.daysLeft });
  }
  const name = short(e.item?.name ?? '');
  const what =
    e.coverageKind === 'part_warranty' && e.partName
      ? t('remind.partWarranty', { name, part: e.partName })
      : t(`remind.coverage.${e.coverageKind ?? 'warranty'}`, { name });
  return e.daysLeft === 0
    ? t('home.warrantyEndsToday', { what })
    : t('home.warrantyEnds', { what, count: e.daysLeft });
}

/** Second line: "boAt Airdopes · Amazon" for a return, the store for a warranty, "Honda City · ACKO" */
export function attentionSub(e: AgendaEntry, t: TFunction): string {
  if (e.renewal) return renewalSubtitle(e.renewal, t);
  if (e.kind === 'return') return [e.item?.name, e.item?.store_name].filter(Boolean).join(' · ');
  return e.item?.store_name ?? '';
}

export function entryIcon(e: AgendaEntry): LucideIcon {
  if (e.renewal) return renewalIcon(e.renewal);
  return itemIcon(e.item?.name ?? '', e.item?.category ?? 'other');
}
