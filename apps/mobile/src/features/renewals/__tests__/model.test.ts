import { documents, renewals } from '@/db/schema';
import type { Db } from '@/db/types';
import { memoryDb } from '@/test/memoryDb';
import { seedRenewals, TODAY } from '@/test/renewalSeed';
import { eq } from 'drizzle-orm';
import {
  deleteRenewal,
  dueThisMonth,
  elapsedShare,
  getRenewal,
  groupRenewals,
  listRenewals,
  markRenewed,
  renewalsForItem,
  renewalsForTab,
  undoRenewed,
} from '../model';

let db: Db;
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

beforeEach(() => {
  n = 0;
  db = memoryDb();
});

describe('renewals list (Designs/Renewals)', () => {
  it('groups by month, with Passport under Later', () => {
    seedRenewals(db, makeId);
    const groups = groupRenewals(renewalsForTab(listRenewals(db, TODAY), 'upcoming'), TODAY);
    expect(groups.map((g) => [g.key, g.renewals.map((r) => r.title)])).toEqual([
      ['2026-12', ['Car insurance', 'PUC certificate', 'RO purifier service']],
      ['2027-01', ['Health insurance', 'Netflix']],
      ['later', ['Passport']],
    ]);
  });

  it('works out days left, state and the linked item', () => {
    const ids = seedRenewals(db, makeId);
    const car = getRenewal(db, ids.insurance, TODAY)!;
    expect(car).toMatchObject({
      daysLeft: 11,
      state: 'due',
      itemName: 'Honda City',
      itemDetail: 'MH 12 AB 3456',
      repeat: { unit: 'year', every: 1 },
    });
    expect(getRenewal(db, ids.health, TODAY)).toMatchObject({ daysLeft: 42, state: 'later' });
    expect(getRenewal(db, ids.insurance, '2026-12-20')).toMatchObject({
      daysLeft: -4,
      state: 'overdue',
    });
    expect(renewalsForItem(db, ids.car, TODAY).map((r) => r.title)).toEqual([
      'Car insurance',
      'PUC certificate',
    ]);
  });

  it('puts overdue ones in this month', () => {
    seedRenewals(db, makeId);
    const groups = groupRenewals(listRenewals(db, '2027-01-18'), '2027-01-18');
    expect(groups[0]?.key).toBe('2027-01');
    expect(groups[0]?.renewals.map((r) => r.title)).toContain('Car insurance');
  });

  it("counts this month's renewals, services included (Home)", () => {
    seedRenewals(db, makeId);
    expect(dueThisMonth(listRenewals(db, TODAY), TODAY).map((r) => r.title)).toEqual([
      'Car insurance',
      'PUC certificate',
      'RO purifier service',
    ]);
  });

  it('shows how much of the period has gone', () => {
    const ids = seedRenewals(db, makeId);
    const share = elapsedShare(getRenewal(db, ids.insurance, TODAY)!, TODAY);
    expect(share).toBeCloseTo(354 / 365, 3);
  });
});

describe('Mark as renewed (FR-REN-3)', () => {
  it('records history and moves to the next due date', () => {
    const ids = seedRenewals(db, makeId);
    const r = getRenewal(db, ids.insurance, TODAY)!;
    expect(markRenewed(db, r, '2026-12-10', 1_520_000)).toBe('2027-12-16');
    const after = getRenewal(db, ids.insurance, TODAY)!;
    expect(after).toMatchObject({
      due_on: '2027-12-16',
      last_done_on: '2026-12-10',
      amount_paise: 1_520_000,
      state: 'later',
    });
    expect(after.history).toEqual([
      { done_on: '2026-12-10', due_on: '2026-12-16', amount_paise: 1_520_000 },
    ]);
    expect(renewalsForTab(listRenewals(db, TODAY), 'done').map((x) => x.title)).toEqual([
      'Car insurance',
    ]);
  });

  it('finishes a one-time renewal, and undo brings it back', () => {
    const ids = seedRenewals(db, makeId);
    const passport = getRenewal(db, ids.passport, TODAY)!;
    expect(markRenewed(db, passport, TODAY, null)).toBeNull();
    expect(getRenewal(db, ids.passport, TODAY)?.state).toBe('done');
    expect(renewalsForTab(listRenewals(db, TODAY), 'upcoming').map((r) => r.title)).not.toContain(
      'Passport',
    );
    undoRenewed(db, ids.passport, passport.amount_paise);
    expect(getRenewal(db, ids.passport, TODAY)).toMatchObject({
      state: 'later',
      last_done_on: null,
      history: [],
    });
  });

  it('deletes a renewal with its documents', () => {
    const ids = seedRenewals(db, makeId);
    db.insert(documents)
      .values({
        id: 'd1',
        vault_id: 'v',
        renewal_id: ids.insurance,
        kind: 'policy',
        file_key: 'k',
        mime_type: 'application/pdf',
        bytes: 1,
        pages: 1,
        sha256: 's',
        upload_state: 'pending',
        source: 'upload',
        created_at: 'x',
        updated_at: 'x',
      } as never)
      .run();
    deleteRenewal(db, ids.insurance);
    expect(getRenewal(db, ids.insurance, TODAY)).toBeNull();
    expect(
      db.select().from(documents).where(eq(documents.id, 'd1')).get()?.deleted_at,
    ).not.toBeNull();
    expect(db.select().from(renewals).all()).toHaveLength(6);
  });

  it('undo also brings back the amount', () => {
    const ids = seedRenewals(db, makeId);
    const before = getRenewal(db, ids.insurance, TODAY)!;
    markRenewed(db, before, TODAY, 9_999_900);
    undoRenewed(db, ids.insurance, before.amount_paise);
    expect(getRenewal(db, ids.insurance, TODAY)).toMatchObject({
      due_on: before.due_on,
      amount_paise: before.amount_paise,
    });
  });
});
