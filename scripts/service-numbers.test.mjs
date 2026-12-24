// node --test scripts/service-numbers.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv, problem, toSql } from './service-numbers.mjs';

const HEAD = 'brand,phone,whatsapp,url,checked_on,seen_on,note\n';
const line = (s) => parseCsv(HEAD + s)[0];

test('reads commas and quotes, and empty values', () => {
  assert.deepEqual(line('LG,1800 1,,https://x.in,,,"a, ""b"""'), {
    brand: 'LG',
    phone: '1800 1',
    whatsapp: '',
    url: 'https://x.in',
    checked_on: '',
    seen_on: '',
    note: 'a, "b"',
  });
});
test('finds what is wrong', () => {
  const is = (s) => problem(line(s), '2026-12-20');
  assert.equal(is('LG,1800 315,,https://x.in,2026-12-20,,'), null);
  assert.equal(is('LG,,,https://x.in,,'), 'no number');
  assert.match(is('LG,call us,,https://x.in,,'), /phone/);
  assert.match(is('LG,1800 315,9800000000,https://x.in,,'), /whatsapp/);
  assert.match(is('LG,1800 315,,https://x.in,2027-01-01,,'), /checked_on/);
  assert.match(is('LG,1800 315,,https://x.in,,2027-01-01,'), /seen_on/);
});
test('only numbers with a date go out', () => {
  const rows = parseCsv(
    `${HEAD}LG,1800 315,,https://x.in,2026-12-02,,\nSony,080 650,,https://y.in,,,\nIFB,080 45,,https://z.in,,2026-12-24,`,
  );
  const sql = toSql(rows);
  assert.ok(
    sql.includes("('LG', '1800 315', null, 'https://x.in', '2026-12-02'::date, null::date)"),
  );
  assert.ok(
    sql.includes("('IFB', '080 45', null, 'https://z.in', null::date, '2026-12-24'::date)"),
  );
  assert.ok(!sql.includes('Sony'));
  assert.ok(!toSql([]).includes('insert'));
  assert.ok(toSql([{ ...rows[0], brand: "O'Neil" }]).includes("'O''Neil'"));
});
