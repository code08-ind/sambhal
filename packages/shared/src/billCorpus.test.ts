import { describe, expect, it } from 'vitest';
import { corpus } from './billCorpus';
import { readBill } from './billText';

describe('every sample bill is read in full', () => {
  it.each(corpus)('$about', ({ text, is }) => {
    const f = readBill(text, '2026-12-31');
    const { name, more, price, parts, ...rest } = is;
    if (name) expect(f.name?.value.toLowerCase()).toContain(name.toLowerCase());
    if (price) expect((f.price ?? f.total)?.value).toBe(Math.round(price * 100));
    if (more !== undefined) expect((f.things?.value.length ?? 1) - 1).toBe(more);
    if (parts) expect(f.parts?.value.map((p) => [p.part, p.months])).toEqual(parts);
    for (const [key, value] of Object.entries(rest))
      expect([key, f[key as 'store']?.value]).toEqual([key, value]);
  });
});
