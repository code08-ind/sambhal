// What a buyer gets to see (FR-SHR-2): the thing, when and where it was bought, the warranty left and
// its service history. Never the owner's name, notes or anything else personal from the app.
import {
  coverageTitle,
  esc,
  formatDate,
  formatMoney,
  paperFacts,
  paperHtml,
  paperSection,
  paperTable,
  warrantyLeft,
} from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import { claimCoverage } from '@/features/claims/model';
import type { ItemDetail } from '@/features/items/model';
import type { ServiceRecord } from '@/features/service/model';

export interface HandoverChoices {
  hideName: boolean;
  hidePrice: boolean;
  withService: boolean;
  /** "1 year of warranty left", as on a shared page */
  long?: boolean;
}

export interface Handover {
  name: string;
  model: string | null;
  serial: string | null;
  bought: string | null;
  store: string | null;
  price: string | null;
  /** The whole-item warranty: the one running, else the last one that ended */
  warranty: { until: string; left: string | null } | null;
  /** Other cover still running ("Motor (part warranty)", "until 27 Nov 2036") */
  others: { title: string; until: string }[];
  services: { date: string; summary: string; detail: string; cost: string | null }[];
}

export function handoverOf(
  detail: ItemDetail,
  records: readonly ServiceRecord[],
  choices: HandoverChoices,
  today: string,
  t: TFunction,
  language: Language,
): Handover {
  const { item, coverages } = detail;
  const { coverage, live } = claimCoverage(detail);
  const money = (paise: number | null) =>
    paise === null || choices.hidePrice ? null : formatMoney(paise);
  return {
    name: item.name,
    model: item.model,
    serial: item.serial_no,
    bought: item.purchase_date && formatDate(item.purchase_date, language),
    store: item.store_name,
    price: money(item.price_paise),
    warranty: coverage && {
      until: formatDate(coverage.ends_on, language),
      left: live ? warrantyLeft(coverage, today, t, choices.long) : null,
    },
    others: coverages
      .filter(
        (c) =>
          c !== coverage &&
          c.status !== 'expired' &&
          // A return is the buyer's own deal with the shop, and insurance is the owner's
          c.kind !== 'return_window' &&
          c.kind !== 'insurance',
      )
      .map((c) => ({
        title: coverageTitle(c, t),
        until: t('handover.until', { date: formatDate(c.ends_on, language) }),
      })),
    services: choices.withService
      ? records.map((r) => ({
          date: formatDate(r.happened_on, language),
          summary: r.summary,
          detail: [r.provider, r.under_warranty ? t('service.underWarranty') : null]
            .filter(Boolean)
            .join(' · '),
          cost: money(r.cost_paise),
        }))
      : [],
  };
}

/** The PDF's first page. Any attached files follow it. */
export function handoverHtml(
  h: Handover,
  hideName: boolean,
  t: TFunction,
  today: string,
  language: Language,
): string {
  return paperHtml(
    {
      title: h.name,
      sub: t('handover.summary'),
      date: formatDate(today, language),
      end: hideName ? t('handover.nameHidden') : undefined,
      body: [
        paperSection(
          t('claim.pdf.product'),
          paperFacts([
            [t('claim.model'), h.model],
            [t('claim.serial'), h.serial],
            [t('handover.bought'), [h.bought, h.store].filter(Boolean).join(' · ')],
            [t('handover.price'), h.price],
          ]),
        ),
        paperSection(
          t('claim.pdf.warranty'),
          paperFacts([
            [
              t('handover.warrantyUntil'),
              h.warranty
                ? `${h.warranty.until} (${h.warranty.left ?? t('handover.ended')})`
                : t('handover.none'),
            ],
            ...h.others.map((o): [string, string] => [o.title, o.until]),
          ]),
        ),
        h.warranty?.left || h.others.length
          ? `<p class="sub" style="margin-top:8px">${esc(t('handover.check'))}</p>`
          : '',
        paperSection(
          t('service.title'),
          paperTable(
            [t('exportData.date'), t('exportData.work'), t('exportData.cost')],
            h.services.map((s) => [
              esc(s.date),
              `<b>${esc(s.summary)}</b>${s.detail ? `<div class="soft">${esc(s.detail)}</div>` : ''}`,
              esc(s.cost ?? ''),
            ]),
            [2],
          ),
        ),
      ].join(''),
    },
    language,
    t,
  );
}
