import { readReminderSettings } from '@sambhal/shared';
import type { Db } from '@/db/types';
import { createItem, saveCoverage, setArchived, setItemStatus } from '@/features/items/model';
import { getRenewal, markRenewed, setRenewalReminders } from '@/features/renewals/model';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { seedRenewals, VAULT } from '@/test/renewalSeed';
import { MAX_SCHEDULED, wantedReminders } from '../plan';

let db: Db;
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const settings = readReminderSettings({}, '21:00', '08:00');
const NOW = '2026-12-05T10:00';

const plan = (extra: Partial<Parameters<typeof wantedReminders>[1]> = {}) =>
  wantedReminders(db, {
    settings,
    now: NOW,
    t: i18n.t.bind(i18n),
    language: 'en',
    ...extra,
  });

beforeEach(async () => {
  n = 0;
  db = memoryDb();
  await i18n.changeLanguage('en');
});

function washer() {
  const id = createItem(db, VAULT, { name: 'LG Washing Machine', category: 'appliance' }, makeId);
  const cov = saveCoverage(
    db,
    { id, vault_id: VAULT },
    { kind: 'warranty', starts_on: '2026-11-28', ends_on: '2026-12-20' },
    undefined,
    makeId,
  );
  return { id, cov };
}

describe('wantedReminders', () => {
  it('plans car insurance at 3 days and on the day (15 days is already past)', () => {
    const ids = seedRenewals(db, makeId);
    const car = plan().filter((w) => w.source_id === ids.insurance);
    expect(car).toEqual([
      expect.objectContaining({
        id: `renewals:${ids.insurance}:3`,
        at: '2026-12-13T09:00',
        title: 'Car insurance renews in 3 days',
        body: 'Honda City · ACKO · ₹14,850. Tap to renew or snooze.',
        url: `/renewals/${ids.insurance}`,
        category: 'renewal',
      }),
      expect.objectContaining({ at: '2026-12-16T09:00', title: 'Car insurance is due today' }),
    ]);
  });

  it('uses other wording for services and ID documents', () => {
    const ids = seedRenewals(db, makeId);
    const titles = plan().map((w) => w.title);
    expect(titles).toContain('RO purifier service is due tomorrow');
    expect(plan({ now: '2031-01-01T10:00' }).find((w) => w.source_id === ids.passport)?.title).toBe(
      'Passport expires in 7 days',
    );
  });

  it('plans warranty reminders with the default 30, 7 and 1 days', () => {
    const { id, cov } = washer();
    expect(plan().filter((w) => w.source_id === cov)).toEqual([
      expect.objectContaining({
        offset: 7,
        at: '2026-12-13T09:00',
        title: 'LG Washing Machine warranty ends in 7 days',
        body: 'Covered until 20 Dec 2026. Tap to see the item.',
        url: `/items/${id}`,
      }),
      expect.objectContaining({ offset: 1, title: 'LG Washing Machine warranty ends tomorrow' }),
    ]);
  });

  it('writes the return window as the design does', () => {
    const id = createItem(db, VAULT, { name: 'boAt Airdopes', category: 'gadget' }, makeId);
    saveCoverage(
      db,
      { id, vault_id: VAULT },
      { kind: 'return_window', starts_on: '2026-12-01', ends_on: '2026-12-08' },
      undefined,
      makeId,
    );
    expect(plan().map((w) => w.title)).toEqual([
      'Return window closes in 2 days · boAt Airdopes',
      'Return window closes today · boAt Airdopes',
    ]);
  });

  it('stops for sold and archived items, and finished renewals', () => {
    const a = washer();
    setItemStatus(db, a.id, 'sold');
    const b = washer();
    setArchived(db, b.id, true);
    const ids = seedRenewals(db, makeId);
    markRenewed(db, getRenewal(db, ids.passport, '2026-12-05')!, '2026-12-05', null);
    const sources = plan({ now: '2031-01-01T10:00' }).map((w) => w.source_id);
    expect(sources).not.toContain(a.cov);
    expect(sources).not.toContain(b.cov);
    expect(sources).not.toContain(ids.passport);
  });

  it("follows a renewal's own timing, and none when turned off", () => {
    const ids = seedRenewals(db, makeId);
    setRenewalReminders(db, ids.insurance, [10, 1]);
    expect(
      plan()
        .filter((w) => w.source_id === ids.insurance)
        .map((w) => w.offset),
    ).toEqual([10, 1]);
    setRenewalReminders(db, ids.insurance, []);
    expect(plan().filter((w) => w.source_id === ids.insurance)).toEqual([]);
  });

  it('adds a snooze for tomorrow', () => {
    const ids = seedRenewals(db, makeId);
    const s = plan({ snoozes: { [`renewals:${ids.insurance}`]: '2026-12-06T09:00' } }).find(
      (w) => w.offset === -1,
    );
    expect(s).toMatchObject({
      id: `renewals:${ids.insurance}:-1`,
      at: '2026-12-06T09:00',
      title: 'Car insurance renews in 10 days',
    });
    expect(
      plan({ snoozes: { [`renewals:${ids.insurance}`]: '2026-12-05T09:00' } }).some(
        (w) => w.offset === -1,
      ),
    ).toBe(false); // already past
  });

  it('writes reminders in Hindi', async () => {
    const ids = seedRenewals(db, makeId);
    await i18n.changeLanguage('hi');
    const w = plan({ language: 'hi' }).find((x) => x.source_id === ids.insurance);
    expect(w?.title).toBe('Car insurance 3 दिन में रिन्यू होना है');
  });

  it('keeps under the iPhone limit, soonest first', () => {
    for (let i = 0; i < 40; i++) washer();
    const all = plan();
    expect(all).toHaveLength(MAX_SCHEDULED);
    expect([...all].sort((a, b) => a.at.localeCompare(b.at))).toEqual(all);
  });
});
