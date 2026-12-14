// The designs' renewals (Designs/Renewals, today 5 Dec 2026) for tests.
import { createItem } from '@/features/items/model';
import { createRenewal } from '@/features/renewals/model';
import type { Db } from '@/db/types';

export const TODAY = '2026-12-05';
export const VAULT = '22222222-2222-4222-8222-222222222222';

export function seedRenewals(db: Db, makeId: () => string) {
  const car = createItem(
    db,
    VAULT,
    { name: 'Honda City', category: 'vehicle', serial_no: 'MH 12 AB 3456' },
    makeId,
  );
  const ids = {
    car,
    insurance: createRenewal(
      db,
      VAULT,
      {
        kind: 'vehicle_insurance',
        title: 'Car insurance',
        item_id: car,
        provider: 'ACKO',
        reference_no: 'ACK-2291-77',
        amount_paise: 1_485_000,
        due_on: '2026-12-16',
        repeat: { unit: 'year', every: 1 },
      },
      makeId,
    ),
    puc: createRenewal(
      db,
      VAULT,
      {
        kind: 'puc',
        title: 'PUC certificate',
        item_id: car,
        due_on: '2026-12-16',
        repeat: { unit: 'month', every: 6 },
      },
      makeId,
    ),
    ro: createRenewal(
      db,
      VAULT,
      {
        kind: 'servicing',
        title: 'RO purifier service',
        provider: 'Kent',
        due_on: '2026-12-16',
        repeat: { unit: 'month', every: 6 },
      },
      makeId,
    ),
    health: createRenewal(
      db,
      VAULT,
      {
        kind: 'health_insurance',
        title: 'Health insurance',
        provider: 'Star Health · Family floater',
        due_on: '2027-01-16',
        repeat: { unit: 'year', every: 1 },
      },
      makeId,
    ),
    netflix: createRenewal(
      db,
      VAULT,
      {
        kind: 'subscription',
        title: 'Netflix',
        due_on: '2027-01-20',
        repeat: { unit: 'month', every: 1 },
      },
      makeId,
    ),
    passport: createRenewal(
      db,
      VAULT,
      {
        kind: 'id_document',
        title: 'Passport',
        provider: 'Amit',
        due_on: '2031-02-03',
        repeat: null,
      },
      makeId,
    ),
  };
  return ids;
}
