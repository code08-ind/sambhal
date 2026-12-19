import { describe, expect, it } from 'vitest';
import { type InsightItem, insights } from './insights';

const TODAY = '2026-12-05';
const item = (over: Partial<InsightItem> = {}): InsightItem => ({
  category: 'appliance',
  price_paise: 100,
  purchase_date: '2026-03-01',
  store_name: 'Croma',
  inactive: false,
  lead: { status: 'covered', kind: 'warranty' },
  ...over,
});

describe('insights', () => {
  it('adds up by category, most first, sold things too', () => {
    const r = insights(
      [
        item(),
        item({ category: 'gadget', price_paise: 300, inactive: true }),
        item({ price_paise: null }),
      ],
      TODAY,
      'all',
    );
    expect(r).toMatchObject({ total: 400, count: 2, unpriced: 1, includesInactive: true });
    expect(r.byCategory).toEqual([
      { key: 'gadget', paise: 300, share: 0.75 },
      { key: 'appliance', paise: 100, share: 0.25 },
    ]);
  });

  it('shows the last four years, with empty ones, and folds the rest', () => {
    const r = insights(
      ['2019-05-01', '2023-01-01', '2025-12-31', null].map((purchase_date) =>
        item({ purchase_date }),
      ),
      TODAY,
      'all',
    );
    expect(r.byYear.map((y) => [y.key, y.paise])).toEqual([
      [2023, 100],
      [2024, 0],
      [2025, 100],
      [2026, 0],
    ]);
    expect(r).toMatchObject({ earlier: 100, undated: 100 });
    expect(insights([item({ purchase_date: null })], TODAY, 'all').byYear).toEqual([]);
  });

  it('has no chart when all of it was long ago, and counts a gift', () => {
    const r = insights(
      [item({ purchase_date: '2015-01-01' }), item({ price_paise: 0 })],
      TODAY,
      'all',
    );
    expect(r).toMatchObject({ byYear: [], firstYear: 2023, earlier: 100, count: 2, unpriced: 0 });
  });

  it('keeps to this year, but coverage is of everything owned', () => {
    const r = insights([item(), item({ purchase_date: '2025-06-01' })], TODAY, 'year');
    expect(r).toMatchObject({ total: 100, count: 1 });
    expect(r.byYear.map((y) => y.key)).toEqual([2026]);
    expect(r.coverage.covered).toBe(2);
  });

  it('treats one store written two ways as one', () => {
    const stores = ['Croma', ' croma', 'Amazon', 'Vijay Sales', 'Shop', null];
    const r = insights(
      stores.map((store_name, n) => item({ store_name, price_paise: 100 - n })),
      TODAY,
      'all',
    );
    expect(r.topStores.map((s) => [s.key, s.paise])).toEqual([
      ['Croma', 199],
      ['Amazon', 98],
      ['Vijay Sales', 97],
    ]);
    expect(r).toMatchObject({ otherStores: 96, noStore: 95 });
  });

  it('counts coverage of what is still owned; a return window is no cover', () => {
    const lead = (status: 'expiring' | 'expired', kind = 'warranty') => ({
      lead: { status, kind },
    });
    const r = insights(
      [
        item(),
        item(lead('expiring')),
        item(lead('expired')),
        item(lead('expiring', 'return_window')),
        item({ lead: null }),
        item({ inactive: true }),
      ],
      TODAY,
      'all',
    );
    expect(r.coverage).toEqual({ covered: 1, expiring: 1, expired: 1, none: 2 });
  });

  it('copes with nothing', () => {
    expect(insights([], TODAY, 'all')).toMatchObject({
      total: 0,
      byCategory: [],
      byYear: [],
      topStores: [],
    });
  });
});
