// Turns supabase/service_numbers.csv into SQL for the hosted database:
//   pnpm --silent service-numbers > numbers.sql   then run it in the Supabase SQL editor
// Only lines with a date in checked_on count: somebody called the number that day and the brand
// answered. Lines without one are left out, and taken off the list if they were on it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Commas inside "quotes" belong to the value */
export function parseCsv(text) {
  const [head, ...rows] = text
    .trim()
    .split(/\r?\n/)
    .map((line) =>
      [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) =>
        (m[1]?.replaceAll('""', '"') ?? m[2] ?? '').trim(),
      ),
    );
  return rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ''])));
}

/** What is wrong with a line, or null */
export function problem(r, today) {
  if (!r.brand) return 'no brand';
  if (!r.phone && !r.whatsapp) return 'no number';
  if (r.phone && !/^\+?[0-9][0-9 -]{3,18}$/.test(r.phone)) return `phone "${r.phone}"`;
  if (r.whatsapp && !/^91\d{10}$/.test(r.whatsapp)) return `whatsapp "${r.whatsapp}"`;
  if (!/^https:\/\//.test(r.url)) return 'no official page';
  if (r.checked_on && !(/^\d{4}-\d\d-\d\d$/.test(r.checked_on) && r.checked_on <= today))
    return `checked_on "${r.checked_on}"`;
  return null;
}

const sql = (v) => (v ? `'${v.replaceAll("'", "''")}'` : 'null');

export function toSql(rows) {
  const ready = rows.filter((r) => r.checked_on);
  const values = ready.map(
    (r) =>
      `  (${[r.brand, r.phone, r.whatsapp, r.url].map(sql).join(', ')}, ${sql(r.checked_on)}::date)`,
  );
  return [
    'begin;',
    '-- All-India numbers only: centres in a city are kept',
    'delete from public.service_centres where city is null;',
    ...(ready.length
      ? [
          'insert into public.service_centres (brand, phone, whatsapp, url, verified_at) values',
          `${values.join(',\n')};`,
        ]
      : []),
    'commit;',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = parseCsv(
    readFileSync(new URL('../supabase/service_numbers.csv', import.meta.url), 'utf8'),
  );
  const today = new Date().toISOString().slice(0, 10);
  const bad = rows.map((r, i) => [i + 2, problem(r, today)]).filter(([, p]) => p);
  const brands = rows.map((r) => r.brand.toLowerCase());
  for (const [i, b] of brands.entries()) if (brands.indexOf(b) !== i) bad.push([i + 2, 'twice']);
  for (const [line, p] of bad) console.error(`service_numbers.csv line ${line}: ${p}`);
  if (bad.length) process.exit(1);
  if (process.argv.includes('--check')) {
    const checked = rows.filter((r) => r.checked_on).length;
    console.log(`service numbers: ${checked} of ${rows.length} checked by phone`);
  } else console.log(toSql(rows));
}
