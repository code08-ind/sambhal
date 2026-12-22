import { expect, test } from 'vitest';
import { centreState, chartTop, csv, fromBox, inIndia, numbers, toBox } from './numbers';
import { adminText } from './text';

test('adds up the week, and takes the newest day', () => {
  const metrics = Object.fromEntries(
    Array.from({ length: 9 }, (_, i) => [
      `2026-12-0${i + 1}`,
      { accounts: 100 + i, accounts_new: 1, active_1_day: i },
    ]),
  );
  const n = numbers(metrics);
  expect(n?.day).toBe('2026-12-09');
  expect(n?.last.accounts).toBe(108);
  expect(n?.week('accounts_new')).toBe(7);
  expect(n?.week('not_there')).toBe(0);
  expect(n?.active).toHaveLength(9);
  expect(numbers({})).toBeNull();
});

test('a chart ends at a round number', () => {
  expect([0, 1, 2, 3, 7, 11, 330, 4001].map(chartTop)).toEqual([2, 2, 2, 4, 10, 20, 400, 6000]);
});

test('a spreadsheet runs nothing from the list', () => {
  expect(csv([['a"b', '=1+1', 'x,y']])).toBe(`"a""b","'=1+1","x,y"`);
});

test('dates and times are India’s', () => {
  expect(inIndia('2026-12-05T20:00:00Z')).toEqual(['2026-12-06', '01:30']);
  expect(toBox(new Date('2026-12-05T04:30:00Z'))).toBe('2026-12-05T10:00');
  expect(fromBox('2026-12-05T10:00')).toBe('2026-12-05T04:30:00.000Z');
  expect(fromBox('')).toBeNull();
});

test('a service number is checked again after half a year', () => {
  expect(centreState({ verified_at: null }, '2026-12-05')).toBe('never');
  expect(centreState({ verified_at: '2026-12-01' }, '2026-12-05')).toBe('fresh');
  expect(centreState({ verified_at: '2026-01-05' }, '2026-12-05')).toBe('old');
});

test('Hindi keeps every blank of the English', () => {
  const blanks = (x: unknown): string[] =>
    typeof x === 'string'
      ? [[...x.matchAll(/\{\w+\}/g)].map(String).sort().join()]
      : Object.values(x as object).flatMap(blanks);
  expect(blanks(adminText.hi)).toEqual(blanks(adminText.en));
});
