import { expect, test } from 'vitest';
import { groups as en } from './en';
import { groups as hi } from './hi';
import { find } from './search';
import { TOPICS } from './types';

const ids = (g: typeof en) => g.flatMap((x) => x.topics.map((t) => t.id));

test('both languages have every topic once, in the same order', () => {
  expect([...ids(en)].sort()).toEqual([...TOPICS].sort());
  expect(ids(hi)).toEqual(ids(en));
  expect(hi.map((g) => g.id)).toEqual(en.map((g) => g.id));
  // Every one is an address on the page (/docs#backup)
  const all = [...ids(en), ...en.map((g) => g.id)];
  expect(new Set(all).size).toBe(all.length);
  const steps = (g: typeof en) =>
    g.flatMap((x) => x.topics.map((t) => [t.id, t.steps?.length ?? 0, t.notes?.length ?? 0]));
  expect(steps(hi)).toEqual(steps(en));
});

test('no prices, and nothing that is not switched on', () => {
  expect(JSON.stringify([en, hi])).not.toMatch(/₹|razorpay/i);
});

test.each([
  ['new phone', 'backup'],
  ['How do I add a bill?', 'add-bill'],
  ['fingerprint', 'app-lock'],
  ['dark mode', 'language-theme'],
  ['refused', 'complaint-letter'],
  ['notif', 'reminders'],
  ['delete my account', 'delete-account'],
  ['puc', 'renewals'],
])('%s finds %s', (typed, id) => {
  expect(
    find(en, typed)
      .slice(0, 2)
      .map((t) => t.id),
  ).toContain(id);
});

test('Hindi, with Hindi or English words', () => {
  expect(find(hi, 'बीमा')[0]?.id).toBe('renewals');
  expect(find(hi, 'नया फ़ोन').map((t) => t.id)).toContain('backup');
  expect(find(hi, 'backup')[0]?.id).toBe('backup');
});

test('nothing typed, or nothing like it, finds nothing', () => {
  expect(find(en, ' ? ')).toEqual([]);
  expect(find(en, 'zebra')).toEqual([]);
});
