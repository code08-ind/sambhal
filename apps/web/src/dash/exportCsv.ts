// Export my data as a spreadsheet: the rows the app writes (apps/mobile settings/exportData.ts)
import { csvFile } from '@sambhal/shared';
import type { Item, RenewalRow } from './data';

const rupees = (paise: number | null) => (paise === null ? '' : (paise / 100).toFixed(2));

export function exportCsv(items: readonly Item[], renewals: readonly RenewalRow[]): string {
  const rows: (string | number | null)[][] = [];
  for (const i of items) {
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
    if (!i.coverages.length) rows.push([...base, '', '', '', '', '', '', i.store_gstin]);
    for (const c of i.coverages)
      rows.push([
        ...base,
        c.part_name ? `${c.kind}:${c.part_name}` : c.kind,
        c.starts_on,
        c.ends_on,
        c.provider ?? null,
        c.policy_no ?? null,
        '',
        i.store_gstin,
      ]);
    for (const s of i.services)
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
  for (const r of renewals)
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
      !r.repeat_unit && r.last_done_on ? 'done' : 'active',
      '',
      '',
      r.due_on,
      r.provider,
      r.reference_no,
      r.repeat_unit ? `${r.repeat_every} ${r.repeat_unit}` : 'once',
      '',
    ]);
  return csvFile(rows);
}
