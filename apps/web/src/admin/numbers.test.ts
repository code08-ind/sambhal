import { expect, test } from 'vitest';
import {
  aiDollars,
  centreState,
  chartTop,
  csv,
  fromBox,
  type Growth,
  inIndia,
  insights,
  joinedBars,
  numbers,
  percentText,
  toBox,
} from './numbers';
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

const growth = (over: Partial<Growth> = {}): Growth => ({
  people: 40,
  joined: 12,
  joined_before: 8,
  active: 20,
  paying: 2,
  things: 30,
  things_before: 10,
  came: 5,
  stayed: 2,
  days: [
    { day: '2026-12-01', joined: 3 },
    { day: '2026-12-02', joined: 9 },
  ],
  did: { all: 12, thing: 10, bill: 8, renewal: 3, claim: 0, family: 1, ai: 4 },
  plans: {},
  versions: { '1.0.1': 5, '1.0.2': 15, '?': 30 },
  platforms: {},
  languages: {},
  modes: {},
  ...over,
});

test('what stands out about the users', () => {
  expect(insights(growth())).toEqual([
    { say: 'grew', count: 12, by: 4 },
    { say: 'best', day: '2026-12-02', count: 9 },
    { say: 'noThing', count: 2 },
    { say: 'old', percent: 75, version: '1.0.2' },
  ]);
  expect(insights(growth({ joined_before: 20 }))[0]).toEqual({ say: 'fell', count: 12, by: 8 });
  // Nobody yet, or too few people for a share to mean anything
  const none = { all: 0, thing: 0, bill: 0, renewal: 0, claim: 0, family: 0, ai: 0 };
  expect(insights(growth({ joined: 0, days: [], did: none, active: 3 }))).toEqual([
    { say: 'none' },
  ]);
});

test('long periods are drawn in weeks, and nobody is lost', () => {
  const days = Array.from({ length: 90 }, (_, i) => ({
    day: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10),
    joined: 1,
  }));
  const { weeks, bars } = joinedBars(days);
  expect(weeks).toBe(true);
  expect(bars.at(-1)).toEqual({ day: days[83]!.day, joined: 7 });
  expect(bars.reduce((n, b) => n + b.joined, 0)).toBe(90);
  expect(joinedBars(days.slice(0, 30)).bars).toHaveLength(30);
});

test('a few of very many are not none', () => {
  expect(percentText(0, 0)).toBe('0%');
  expect(percentText(0, 500)).toBe('0%');
  expect(percentText(1, 500)).toBe('<1%');
  expect(percentText(1, 2)).toBe('50%');
});

test('what the AI cost', () => {
  expect(aiDollars({ tokens_in: 1_000_000, tokens_out: 100_000 })).toBeCloseTo(0.55);
});
