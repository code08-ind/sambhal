import { coverageEnd } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { coverages, items, outbox, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { memoryDb } from '@/test/memoryDb';
import {
  activeFilterCount,
  applyFilters,
  createItem,
  deleteItem,
  getItem,
  groupItems,
  listItems,
  noFilters,
  personalVaultId,
  roomsInUse,
  saveCoverage,
  setArchived,
  setItemStatus,
  updateItem,
} from '../model';

const TODAY = '2026-12-05'; // the designs' "today"
const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

/** The Items screen's example data */
function seed(db: Db) {
  const add = (
    name: string,
    fields: Partial<Parameters<typeof createItem>[2]>,
    cov?: {
      starts: string;
      months?: number;
      ends?: string;
      kind?: 'warranty' | 'part_warranty';
      part?: string;
    },
  ) => {
    const id = createItem(db, VAULT, { name, category: 'appliance', ...fields }, makeId);
    if (cov) {
      saveCoverage(
        db,
        { id, vault_id: VAULT },
        {
          kind: cov.kind ?? 'warranty',
          part_name: cov.part,
          starts_on: cov.starts,
          ends_on: cov.ends ?? coverageEnd(cov.starts, cov.months ?? 12),
        },
        undefined,
        makeId,
      );
    }
    return id;
  };
  return {
    fridge: add(
      'Samsung 253L Fridge',
      { room: 'Kitchen', store_name: 'Croma', purchase_date: '2024-12-26', price_paise: 2649000 },
      { starts: '2024-12-26', months: 24 },
    ),
    mixer: add(
      'Prestige Mixer Grinder',
      { room: 'Kitchen', store_name: 'Amazon' },
      { starts: '2025-01-15', ends: '2027-01-15' },
    ),
    washer: add(
      'LG Washing Machine',
      {
        room: 'Utility area',
        store_name: 'Croma',
        purchase_date: '2026-11-28',
        price_paise: 3299000,
      },
      { starts: '2026-11-28', months: 24 },
    ),
    tv: add(
      'Sony Bravia 55" TV',
      { room: 'Living room', category: 'electronics', price_paise: 5799000 },
      { starts: '2025-08-09', months: 24 },
    ),
    ac: add('Voltas 1.5T AC', { room: 'Living room' }, { starts: '2023-04-02', months: 12 }),
    heater: add('Havells Room Heater', {}),
  };
}

beforeEach(() => {
  n = 0;
});

describe('items model', () => {
  it('works out each item’s status for today', () => {
    const db = memoryDb();
    const ids = seed(db);
    const byId = Object.fromEntries(listItems(db, TODAY).map((i) => [i.id, i]));
    expect(byId[ids.fridge]?.lead).toMatchObject({ status: 'expiring', daysLeft: 20 });
    expect(byId[ids.washer]?.lead).toMatchObject({
      status: 'covered',
      daysLeft: 723,
      ends_on: '2028-11-27',
    });
    expect(byId[ids.ac]?.lead?.status).toBe('expired');
    expect(byId[ids.heater]?.lead).toBeNull();
  });

  it('a new day can change the status', () => {
    const db = memoryDb();
    const { fridge } = seed(db); // warranty ends 25 Dec 2026
    const on = (day: string) => listItems(db, day).find((i) => i.id === fridge)?.lead?.status;
    expect(on('2026-11-24')).toBe('covered');
    expect(on('2026-11-25')).toBe('expiring');
    expect(on('2026-12-25')).toBe('expiring');
    expect(on('2026-12-26')).toBe('expired');
  });

  it('lets the longest whole-item coverage speak for the item, not a part warranty', () => {
    const db = memoryDb();
    const { washer } = seed(db);
    saveCoverage(
      db,
      { id: washer, vault_id: VAULT },
      {
        kind: 'part_warranty',
        part_name: 'Motor',
        starts_on: '2026-11-28',
        ends_on: coverageEnd('2026-11-28', 120),
      },
      undefined,
      makeId,
    );
    saveCoverage(
      db,
      { id: washer, vault_id: VAULT },
      { kind: 'return_window', starts_on: '2026-11-28', ends_on: '2026-12-07' },
      undefined,
      makeId,
    );
    const detail = getItem(db, washer, TODAY);
    expect(detail?.lead).toMatchObject({ kind: 'warranty', daysLeft: 723 });
    expect(detail?.coverages.map((c) => c.kind)).toEqual([
      'warranty',
      'return_window',
      'part_warranty',
    ]);
    expect(detail?.coverages[2]).toMatchObject({ part_name: 'Motor', daysLeft: 3645 });
  });

  it('filters by status, category and room', () => {
    const db = memoryDb();
    seed(db);
    const all = listItems(db, TODAY);
    const names = (f: Partial<typeof noFilters>) =>
      applyFilters(all, { ...noFilters, ...f }).map((i) => i.name);
    expect(names({ status: 'expiring' })).toEqual(['Samsung 253L Fridge']);
    expect(names({ status: 'expired' })).toEqual(['Voltas 1.5T AC']);
    expect(names({ categories: ['electronics'] })).toEqual(['Sony Bravia 55" TV']);
    expect(names({ rooms: ['Kitchen'] })).toEqual([
      'Samsung 253L Fridge',
      'Prestige Mixer Grinder',
    ]);
    expect(
      activeFilterCount({ ...noFilters, status: 'covered', rooms: ['Kitchen', 'Bedroom'] }),
    ).toBe(3);
  });

  it('sorts by expiry: soonest first, then expired, then no coverage', () => {
    const db = memoryDb();
    seed(db);
    expect(applyFilters(listItems(db, TODAY), noFilters).map((i) => i.name)).toEqual([
      'Samsung 253L Fridge',
      'Prestige Mixer Grinder',
      'Sony Bravia 55" TV',
      'LG Washing Machine',
      'Voltas 1.5T AC',
      'Havells Room Heater',
    ]);
  });

  it('sorts by price, highest first, items without a price last', () => {
    const db = memoryDb();
    seed(db);
    const sorted = applyFilters(listItems(db, TODAY), { ...noFilters, sort: 'price' });
    expect(sorted.slice(0, 3).map((i) => i.name)).toEqual([
      'Sony Bravia 55" TV',
      'LG Washing Machine',
      'Samsung 253L Fridge',
    ]);
  });

  it('groups by room in list order, with no-room items last', () => {
    const db = memoryDb();
    seed(db);
    const groups = groupItems(applyFilters(listItems(db, TODAY), noFilters));
    expect(groups.map((g) => g.key)).toEqual(['Kitchen', 'Living room', 'Utility area', null]);
    expect(roomsInUse(listItems(db, TODAY))).toEqual(['Kitchen', 'Living room', 'Utility area']);
  });

  it('groups by category when no item has a room', () => {
    const db = memoryDb();
    createItem(db, VAULT, { name: 'Phone', category: 'gadget' }, makeId);
    createItem(db, VAULT, { name: 'Sofa', category: 'furniture' }, makeId);
    expect(groupItems(listItems(db, TODAY))).toMatchObject([
      { key: 'gadget', by: 'category' },
      { key: 'furniture', by: 'category' },
    ]);
  });

  it('saves only tidy values and queues every change for sync', () => {
    const db = memoryDb();
    const id = createItem(
      db,
      VAULT,
      { name: '  Havells Room Heater ', category: 'appliance', brand: ' ', room: ' Bedroom ' },
      makeId,
    );
    expect(db.select().from(items).where(eq(items.id, id)).get()).toMatchObject({
      name: 'Havells Room Heater',
      brand: null,
      room: 'Bedroom',
      source: 'manual',
      vault_id: VAULT,
    });
    updateItem(db, id, { name: 'Havells Heater', category: 'appliance', price_paise: 349900 });
    expect(db.select().from(items).where(eq(items.id, id)).get()?.price_paise).toBe(349900);
    expect(db.select().from(outbox).all()).toHaveLength(1); // one pending upsert per row
    expect(() => createItem(db, VAULT, { name: '   ', category: 'other' }, makeId)).toThrow();
  });

  it('sold and archived items are inactive', () => {
    const db = memoryDb();
    const { tv, ac } = seed(db);
    setItemStatus(db, tv, 'sold');
    setArchived(db, ac, true);
    const byId = Object.fromEntries(listItems(db, TODAY).map((i) => [i.id, i]));
    expect(byId[tv]).toMatchObject({ status: 'sold', inactive: true });
    expect(byId[tv]?.status_changed_at).not.toBeNull();
    expect(byId[ac]?.inactive).toBe(true);
    setArchived(db, ac, false);
    expect(listItems(db, TODAY).find((i) => i.id === ac)?.inactive).toBe(false);
  });

  it('deleting an item removes its coverages too', () => {
    const db = memoryDb();
    const { washer } = seed(db);
    deleteItem(db, washer);
    expect(getItem(db, washer, TODAY)).toBeNull();
    expect(listItems(db, TODAY).map((i) => i.id)).not.toContain(washer);
    const left = db.select().from(coverages).where(eq(coverages.item_id, washer)).all();
    expect(left.every((c) => c.deleted_at !== null)).toBe(true);
  });

  it('refuses coverages that end before they start, and part warranties without a part', () => {
    const db = memoryDb();
    const { heater } = seed(db);
    const item = { id: heater, vault_id: VAULT };
    expect(() =>
      saveCoverage(db, item, { kind: 'warranty', starts_on: '2026-12-05', ends_on: '2026-12-01' }),
    ).toThrow();
    expect(() =>
      saveCoverage(db, item, {
        kind: 'part_warranty',
        starts_on: '2026-12-05',
        ends_on: '2036-12-04',
      }),
    ).toThrow();
  });

  it('finds the personal vault once it has synced', () => {
    const db = memoryDb();
    expect(personalVaultId(db, USER)).toBeNull();
    db.insert(vaults)
      .values({
        id: VAULT,
        kind: 'personal',
        name: 'Me',
        owner_id: USER,
        created_at: 'x',
        updated_at: 'x',
        server_seq: 3,
      })
      .run();
    expect(personalVaultId(db, USER)).toBe(VAULT);
  });
});
