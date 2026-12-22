// Export my data (Designs/Export data; FR-SHR-1): a CSV for spreadsheets and a readable PDF summary
// of items, coverages and renewals, made on the phone from its own copy. The full backup with
// bill files is exportBackup.ts.
import { formatDate, formatMoney } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import type { Db } from '@/db/types';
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

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildPdfHtml(
  db: Db,
  today: string,
  o: ExportOptions,
  t: TFunction,
  language: Language,
): string {
  const d = (x: string | null) => (x ? formatDate(x, language) : '');
  const items = listItems(db, today)
    .filter((i) => i.vault_id !== o.withoutVault)
    .filter((i) => o.includeArchived || !i.archived_at);
  const itemRows = items
    .map((i) => {
      const lead = i.lead;
      return `<tr><td>${esc(i.name)}</td><td>${esc(i.store_name ?? '')}</td><td>${d(i.purchase_date)}</td><td>${i.price_paise !== null ? formatMoney(i.price_paise) : ''}</td><td>${lead ? `${esc(t(`coverageKind.${lead.kind}`))} · ${d(lead.ends_on)}` : ''}</td></tr>`;
    })
    .join('');
  const renewalRows = listRenewals(db, today)
    .filter((r) => r.vault_id !== o.withoutVault)
    .map(
      (r) =>
        `<tr><td>${esc(r.title)}</td><td>${esc(r.provider ?? '')}</td><td>${d(r.due_on)}</td><td>${r.amount_paise !== null ? formatMoney(r.amount_paise) : ''}</td><td>${esc(repeatText(r.repeat, t))}</td></tr>`,
    )
    .join('');
  return `<html><head><meta charset="utf-8"/><style>
body{font-family:'Noto Sans Devanagari','Inter',sans-serif;color:#111214;padding:32px;font-size:12px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:24px 0 8px}p{color:#5B5F66;margin:0}
table{border-collapse:collapse;width:100%}th{text-align:left;color:#5B5F66;font-weight:600}
th,td{border-bottom:1px solid #E6E6E3;padding:6px 4px;vertical-align:top}</style></head><body>
<h1>${esc(t('exportData.pdfTitle'))}</h1><p>${esc(t('exportData.pdfMade', { date: d(today) }))}</p>
<h2>${esc(t('exportData.items', { count: items.length }))}</h2>
<table><tr><th>${esc(t('claim.item'))}</th><th>${esc(t('itemDetail.store'))}</th><th>${esc(t('itemDetail.bought'))}</th><th>${esc(t('itemDetail.price'))}</th><th>${esc(t('exportData.coverage'))}</th></tr>${itemRows}</table>
<h2>${esc(t('renewals.title'))}</h2>
<table><tr><th>${esc(t('renewalForm.name'))}</th><th>${esc(t('renewalForm.provider'))}</th><th>${esc(t('renewalForm.dueDate'))}</th><th>${esc(t('renewalForm.amount'))}</th><th>${esc(t('renewalForm.repeats'))}</th></tr>${renewalRows}</table>
</body></html>`;
}
