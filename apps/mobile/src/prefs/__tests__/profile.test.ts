import { act } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { outbox, profiles } from '@/db/schema';
import type { Db } from '@/db/types';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { applyProfileSync, requestProfilePush } from '../profile';
import { usePrefs } from '../store';

const USER = '11111111-1111-4111-8111-111111111111';
const initial = usePrefs.getState();

function addProfile(db: Db, values: Partial<typeof profiles.$inferInsert> = {}) {
  db.insert(profiles)
    .values({
      id: USER,
      display_name: 'Amit',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      server_seq: 7,
      ...values,
    })
    .run();
}

const profile = (db: Db) => db.select().from(profiles).where(eq(profiles.id, USER)).get();
const queued = (db: Db) => db.select().from(outbox).all();

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
// As if this phone's time zone was saved before
beforeEach(() => usePrefs.setState({ ...initial, timeZone: ZONE }, true));
afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('profile push and pull', () => {
  it('does nothing when nothing is pending', () => {
    const db = memoryDb();
    addProfile(db);
    expect(applyProfileSync(db, USER)).toBe('done');
    expect(queued(db)).toHaveLength(0);
  });

  it('takes a change made on another phone or by the helper, but not over a new account being set up', async () => {
    const db = memoryDb();
    addProfile(db, {
      ui_mode: 'simple',
      language: 'hi',
      theme: 'dark',
      reminder_defaults: { owned_types: ['car'] },
      updated_by: USER,
    });
    usePrefs.setState({ uiMode: 'standard', language: 'en', setupDone: false });
    applyProfileSync(db, USER);
    expect(usePrefs.getState().uiMode).toBe('standard');
    usePrefs.setState({ setupDone: true });
    await act(async () => void applyProfileSync(db, USER));
    expect(usePrefs.getState()).toMatchObject({
      uiMode: 'simple',
      language: 'hi',
      theme: 'dark',
      ownedTypes: ['car'],
    });
    expect(queued(db)).toHaveLength(0);
  });

  it('a change waiting on this phone wins over what the account still says', () => {
    const db = memoryDb();
    addProfile(db, { theme: 'light' });
    usePrefs.setState({ setupDone: true, theme: 'dark', language: 'en' });
    requestProfilePush();
    expect(applyProfileSync(db, USER)).toBe('pushed');
    expect(usePrefs.getState().theme).toBe('dark');
    expect(applyProfileSync(db, USER)).toBe('done');
    expect(usePrefs.getState().theme).toBe('dark');
  });

  it('saves that the account was set up, also when nothing was picked', () => {
    const db = memoryDb();
    addProfile(db);
    requestProfilePush();
    expect(applyProfileSync(db, USER)).toBe('pushed');
    expect(profile(db)?.reminder_defaults).toEqual({ owned_types: [] });
  });

  it('waits until the profile has synced to the phone', () => {
    const db = memoryDb();
    requestProfilePush();
    expect(applyProfileSync(db, USER)).toBe('waiting');
    expect(usePrefs.getState().profileSync).toBe('push');
  });

  it('pushes the choices from onboarding, keeping other reminder defaults', () => {
    const db = memoryDb();
    addProfile(db, { reminder_defaults: { warranty_days: [30, 7] } });
    usePrefs.setState({
      uiMode: 'simple',
      theme: 'highContrast',
      language: 'hi',
      ownedTypes: ['fridge', 'car'],
    });
    requestProfilePush();

    expect(applyProfileSync(db, USER)).toBe('pushed');
    expect(profile(db)).toMatchObject({
      ui_mode: 'simple',
      theme: 'high_contrast',
      language: 'hi',
      reminder_defaults: { warranty_days: [30, 7], owned_types: ['fridge', 'car'] },
    });
    expect(queued(db)).toEqual([expect.objectContaining({ table_name: 'profiles', row_id: USER })]);
    expect(usePrefs.getState().profileSync).toBeNull();
  });

  it('after Log in, takes mode, theme and owned types from the account', () => {
    const db = memoryDb();
    addProfile(db, {
      ui_mode: 'simple',
      theme: 'dark',
      language: 'hi',
      reminder_defaults: { owned_types: ['bike', 'unknown'] },
    });
    usePrefs.setState({ profileSync: 'pull' }); // language never picked on this phone

    expect(applyProfileSync(db, USER)).toBe('done');
    expect(usePrefs.getState()).toMatchObject({
      uiMode: 'simple',
      theme: 'dark',
      language: 'hi',
      ownedTypes: ['bike'],
      profileSync: null,
    });
    expect(i18n.language).toBe('hi');
    expect(queued(db)).toHaveLength(0);
  });

  it('after Log in, keeps and saves the language picked on Welcome', () => {
    const db = memoryDb();
    addProfile(db, { language: 'en', ui_mode: 'simple' });
    usePrefs.setState({ profileSync: 'pull', language: 'hi' });

    expect(applyProfileSync(db, USER)).toBe('pushed');
    expect(profile(db)).toMatchObject({ language: 'hi', ui_mode: 'simple' });
    expect(usePrefs.getState().uiMode).toBe('simple');
  });

  it('saves the time zone when this phone has moved, and not again', () => {
    const db = memoryDb();
    addProfile(db, { time_zone: 'Pacific/Apia' });
    expect(applyProfileSync(db, USER)).toBe('done'); // the other phone's: this one hasn't moved
    usePrefs.setState({ timeZone: 'Europe/Paris' });
    expect(applyProfileSync(db, USER)).toBe('pushed');
    expect(profile(db)?.time_zone).toBe(ZONE);
    expect(applyProfileSync(db, USER)).toBe('done');
  });
});
