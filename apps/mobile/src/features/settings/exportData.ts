// Export my data (Designs/Export data; FR-SHR-1): a CSV for spreadsheets and a readable PDF summary
// of items, coverages and renewals, made on the phone from its own copy. The full backup with
// bill files is exportBackup.ts.
import {
  coverageTitle,
  esc,
  formatDate,
  formatMoney,
  paperHtml,
  paperSection,
  paperTable,
  paperTotals,
} from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import type { Db } from '@/db/types';
import { homeSummary } from '@/features/home/agenda';
import { getItem, listItems } from '@/features/items/model';
import { serviceFor } from '@/features/service/model';
import { listRenewals } from '@/features/renewals/model';
import { repeatText } from '@/features/renewals/look';

export interface ExportOptions {
  includeArchived: boolean;
  /** Leave out what is in this vault (the family's) */
  withoutVault?: string | null;
}

/** A CSV cell: quoted when needed; a leading = + - @ tab or CR is prefixed so spreadsheets don't run it */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const rupees = (paise: number | null) => (paise === null ? '' : (paise / 100).toFixed(2));

/** One CSV: a row per coverage (an item without one gets one row) and per service record, then a row per renewal */
export function buildCsv(db: Db, today: string, o: ExportOptions): string {
  const head = [
    'type',
    'name',
    'category',
    'brand',
    'model',
    'serial_no',
    'store',
    'purchase_date',
    'price_inr',
    'room',
    'status',
    'coverage',
    'starts_on',
    'ends_on',
    'provider',
    'reference_no',
    'repeats',
    'store_gstin',
  ];
  const rows: (string | number | null)[][] = [];
  for (const i of listItems(db, today).filter((i) => i.vault_id !== o.withoutVault)) {
    if (i.archived_at && !o.includeArchived) continue;
    const covs = getItem(db, i.id, today)?.coverages ?? [];
    const base = [
      'item',
      i.name,
      i.category,
      i.brand,
      i.model,
      i.serial_no,
      i.store_name,
      i.purchase_date,
      rupees(i.price_paise),
      i.room,
      i.archived_at ? 'archived' : i.status,
    ];
    if (!covs.length) rows.push([...base, '', '', '', '', '', '', i.store_gstin]);
    for (const c of covs)
      rows.push([
        ...base,
        c.part_name ? `${c.kind}:${c.part_name}` : c.kind,
        c.starts_on,
        c.ends_on,
        c.provider,
        c.policy_no,
        '',
        i.store_gstin,
      ]);
    for (const s of serviceFor(db, i.id))
      rows.push([
        'service',
        `${i.name}: ${s.summary}`,
        i.category,
        i.brand,
        i.model,
        i.serial_no,
        '',
        s.happened_on,
        rupees(s.cost_paise),
        '',
        s.under_warranty ? 'under_warranty' : '',
        '',
        '',
        '',
        s.provider,
        '',
        '',
        '',
      ]);
  }
  for (const r of listRenewals(db, today).filter((r) => r.vault_id !== o.withoutVault)) {
    rows.push([
      'renewal',
      r.title,
      r.kind,
      '',
      '',
      '',
      '',
      r.last_done_on,
      rupees(r.amount_paise),
      '',
      r.state === 'done' ? 'done' : 'active',
      '',
      '',
      r.due_on,
      r.provider,
      r.reference_no,
      r.repeat ? `${r.repeat.every} ${r.repeat.unit}` : 'once',
      '',
    ]);
  }
  // A byte order mark so Excel opens Hindi text correctly
  return `\uFEFF${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export function buildPdfHtml(
  db: Db,
  today: string,
  o: ExportOptions,
  t: TFunction,
  language: Language,
  owner: string | null = null,
): string {
  const d = (x: string | null) => (x ? formatDate(x, language) : '');
  const money = (p: number | null) => (p === null ? '' : formatMoney(p));
  const soft = (parts: (string | null | undefined)[]) => {
    const line = parts.filter(Boolean).join(' · ');
    return line ? `<div class="soft">${esc(line)}</div>` : '';
  };
  const items = listItems(db, today)
    .filter((i) => i.vault_id !== o.withoutVault)
    .filter((i) => o.includeArchived || !i.archived_at);
  const sum = homeSummary(items);
  const services: string[][] = [];
  const rows = items.map((i, n) => {
    const covers = getItem(db, i.id, today)?.coverages ?? [];
    for (const s of serviceFor(db, i.id))
      services.push([
        esc(d(s.happened_on)),
        `<b>${esc(i.name)}</b>`,
        `${esc(s.summary)}${soft([s.provider, s.under_warranty ? t('service.underWarranty') : null])}`,
        esc(money(s.cost_paise)),
      ]);
    return [
      String(n + 1),
      `<b>${esc(i.name)}</b>${soft([
        t(`items.category.${i.category}`),
        i.room,
        i.archived_at ? t('exportData.archivedMark') : null,
      ])}${soft([
        i.model && t('claim.msgModel', { model: i.model }),
        i.serial_no && t('claim.msgSerial', { serial: i.serial_no }),
      ])}`,
      `${esc(d(i.purchase_date))}${soft([i.store_name])}`,
      covers.length
        ? covers
            .map(
              (c) =>
                `<div>${esc(coverageTitle(c, t))}</div>${soft([
                  `${d(c.starts_on)} - ${d(c.ends_on)}`,
                  t(`status.${c.status}`),
                  c.provider,
                  c.policy_no,
                ])}`,
            )
            .join('')
        : `<span class="soft">${esc(t('exportData.noCover'))}</span>`,
      esc(money(i.price_paise)),
    ];
  });
  const renewals = listRenewals(db, today)
    .filter((r) => r.vault_id !== o.withoutVault)
    .map((r) => [
      `<b>${esc(r.title)}</b>${soft([r.provider, r.reference_no])}`,
      esc(d(r.due_on)),
      esc(repeatText(r.repeat, t)),
      esc(money(r.amount_paise)),
    ]);
  return paperHtml(
    {
      title: t('exportData.pdfTitle'),
      sub: owner ? t('exportData.owner', { name: owner }) : undefined,
      date: d(today),
      body: [
        paperTotals([
          [t('exportData.tItems'), String(items.length)],
          [t('exportData.tValue'), formatMoney(sum.totalValue)],
          [t('exportData.tCovered'), String(sum.protectedCount)],
          [t('exportData.tSoon'), String(sum.expiringSoon)],
        ]),
        paperSection(
          t('exportData.items', { count: items.length }),
          paperTable(
            [
              '#',
              t('exportData.colItem'),
              t('exportData.colBought'),
              t('exportData.colCover'),
              t('itemDetail.price'),
            ],
            rows,
            [4],
          ) || `<p class="sub">${esc(t('exportData.nothing'))}</p>`,
        ),
        paperSection(
          t('exportData.service'),
          paperTable(
            [
              t('exportData.date'),
              t('exportData.colItem'),
              t('exportData.work'),
              t('exportData.cost'),
            ],
            services,
            [3],
          ),
        ),
        paperSection(
          t('renewals.title'),
          paperTable(
            [
              t('renewalForm.name'),
              t('renewalForm.dueDate'),
              t('renewalForm.repeats'),
              t('renewalForm.amount'),
            ],
            renewals,
            [3],
          ),
        ),
      ].join(''),
    },
    language,
    t,
  );
}
