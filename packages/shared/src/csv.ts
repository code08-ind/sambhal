// The spreadsheet of Export my data (FR-SHR-1), the same from the app and the website
/** A CSV cell: quoted when needed; a leading = + - @ tab or CR is prefixed so spreadsheets don't run it */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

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

/** The whole file: the heading and the rows, in the columns above */
export function csvFile(rows: (string | number | null)[][]): string {
  // A byte order mark so Excel opens Hindi text correctly
  return `\uFEFF${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
