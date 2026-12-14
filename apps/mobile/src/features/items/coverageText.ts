import type { TFunction } from 'i18next';
import type { CoverageNow } from './model';

/** "Motor (part warranty)" or "Extended warranty" */
export function coverageTitle(c: Pick<CoverageNow, 'kind' | 'part_name'>, t: TFunction): string {
  return c.kind === 'part_warranty' && c.part_name
    ? t('itemDetail.part', { part: c.part_name })
    : t(`coverageKind.${c.kind}`);
}

/** Time left in the largest unit that reads well: "9 yrs left", "5 months left", "20 days left" */
export function timeLeft(daysLeft: number, t: TFunction): string {
  if (daysLeft === 0) return t('status.lastDay');
  if (daysLeft >= 730) return t('itemDetail.yearsLeft', { count: Math.floor(daysLeft / 365) });
  if (daysLeft >= 90) return t('itemDetail.monthsLeft', { count: Math.floor(daysLeft / 30) });
  return t('status.daysLeft', { count: daysLeft });
}
