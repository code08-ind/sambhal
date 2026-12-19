// What a buyer gets to see (FR-SHR-2): the thing, when and where it was bought, the warranty left and
// its service history. Never the owner's name, notes or anything else personal from the app.
import { addDays, coverageTitle, formatDate, formatMoney, monthsLeft } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import { claimCoverage } from '@/features/claims/model';
import type { CoverageNow, ItemDetail } from '@/features/items/model';
import type { ServiceRecord } from '@/features/service/model';

export interface HandoverChoices {
  hideName: boolean;
  hidePrice: boolean;
  withService: boolean;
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

/** "1 year 8 months left", or days in the last month */
export function leftText(c: CoverageNow, today: string, t: TFunction): string {
  const months = monthsLeft(today, addDays(c.ends_on, 1)); // the last day counts
  if (!months) {
    return c.daysLeft ? t('status.daysLeft', { count: c.daysLeft }) : t('status.lastDay');
  }
  const years = Math.floor(months / 12);
  const time = [
    years ? t('claim.years', { count: years }) : null,
    months % 12 ? t('claim.months', { count: months % 12 }) : null,
  ];
  return t('handover.left', { time: time.filter(Boolean).join(' ') });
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
      left: live ? leftText(coverage, today, t) : null,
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

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The PDF's first page. Any attached files follow it. */
export function handoverHtml(h: Handover, hideName: boolean, t: TFunction): string {
  const rows: [string, string | null][] = [
    [t('claim.model'), h.model],
    [t('claim.serial'), h.serial],
    [t('handover.bought'), [h.bought, h.store].filter(Boolean).join(' · ') || null],
    [t('handover.price'), h.price],
    [
      t('handover.warrantyUntil'),
      h.warranty
        ? `${h.warranty.until} (${h.warranty.left ?? t('handover.ended')})`
        : t('handover.none'),
    ],
    ...h.others.map((o): [string, string] => [o.title, o.until]),
  ];
  const line = (a: string, b: string) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  return `<html><head><meta charset="utf-8"/><style>
body{font-family:'Noto Sans Devanagari','Inter',sans-serif;color:#111214;padding:40px;font-size:14px;line-height:1.5}
h1{font-size:24px;margin:0 0 20px}h2{font-size:17px;margin:28px 0 4px}.sub{color:#5B5F66;margin:0}
table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #E6E6E3;padding:8px 0;vertical-align:top}
td:first-child{color:#5B5F66;width:35%;padding-right:16px}tr{page-break-inside:avoid}
</style></head><body>
<p class="sub">${esc(t('handover.summary'))}</p><h1>${esc(h.name)}</h1>
<table>${rows
    .filter((r): r is [string, string] => !!r[1])
    .map(([k, v]) => line(esc(k), esc(v)))
    .join('')}</table>
${h.warranty?.left || h.others.length ? `<p class="sub" style="margin-top:12px">${esc(t('handover.check'))}</p>` : ''}
${
  h.services.length
    ? `<h2>${esc(t('service.title'))}</h2><table>${h.services
        .map((s) =>
          line(
            esc(s.date),
            [`<b>${esc(s.summary)}</b>`, esc([s.detail, s.cost].filter(Boolean).join(' · '))]
              .filter(Boolean)
              .join('<br/>'),
          ),
        )
        .join('')}</table>`
    : ''
}
<p class="sub" style="margin-top:28px">${esc([hideName ? t('handover.nameHidden') : null, t('handover.made')].filter(Boolean).join(' · '))}</p>
</body></html>`;
}
