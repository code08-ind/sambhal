// The designs' example household (today 5 Dec 2026) for step 5 tests: items with warranties and
// a return window, plus the renewals from renewalSeed.
import { coverageEnd } from '@sambhal/shared';
import { documents } from '@/db/schema';
import type { Db } from '@/db/types';
import { createItem, saveCoverage } from '@/features/items/model';
import { seedRenewals, VAULT } from './renewalSeed';

export function seedHome(db: Db, makeId: () => string) {
  const add = (
    name: string,
    fields: Record<string, unknown>,
    cov: { kind?: 'warranty' | 'return_window'; starts: string; ends: string } | null,
  ) => {
    const id = createItem(db, VAULT, { name, category: 'appliance', ...fields }, makeId);
    if (cov)
      saveCoverage(
        db,
        { id, vault_id: VAULT },
        { kind: cov.kind ?? 'warranty', starts_on: cov.starts, ends_on: cov.ends },
        undefined,
        makeId,
      );
    return id;
  };
  const ids = {
    washer: add(
      'LG Washing Machine',
      {
        brand: 'LG',
        model: 'FHM1408BDL',
        serial_no: '405KWXY01234',
        store_name: 'Croma',
        purchase_date: '2026-11-28',
        price_paise: 3_299_000,
      },
      { starts: '2026-11-28', ends: coverageEnd('2026-11-28', 24) },
    ),
    fridge: add(
      'Samsung 253L Fridge',
      {
        brand: 'Samsung',
        store_name: 'Croma',
        purchase_date: '2024-12-26',
        price_paise: 2_490_000,
      },
      { starts: '2024-12-26', ends: '2026-12-25' },
    ),
    earbuds: add(
      'boAt Airdopes',
      {
        category: 'gadget',
        store_name: 'Amazon',
        purchase_date: '2026-11-28',
        price_paise: 149_900,
      },
      { kind: 'return_window', starts: '2026-11-28', ends: '2026-12-05' },
    ),
    ac: add(
      'Voltas 1.5T AC',
      { brand: 'Voltas', store_name: 'Vijay Sales' },
      { starts: '2023-04-03', ends: '2024-04-02' },
    ),
    ...seedRenewals(db, makeId),
  };
  db.insert(documents)
    .values({
      id: makeId(),
      vault_id: VAULT,
      item_id: ids.fridge,
      kind: 'invoice',
      file_key: 'k',
      mime_type: 'image/jpeg',
      bytes: 1,
      pages: 1,
      sha256: 's',
      upload_state: 'pending',
      source: 'scan',
      extracted: { store: 'Croma', text: 'CROMA\nSAMSUNG RT28 253L\nGrand Total 24,900' },
      created_at: 'x',
      updated_at: 'x',
    } as never)
    .run();
  return ids;
}
