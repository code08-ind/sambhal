// Keeps the phone's display choices and the account's profile in step (FR-AUTH-2, FR-AUTH-3, FR-SET-3).
//
// The profile reaches the phone with the first sync after sign-in, so a change can't always be
// written straight away. Instead a flag is left in prefs and handled after each sync, once the
// profile row is on the phone:
// - 'push': this phone's choices win (after onboarding, or a change in Settings).
// - 'pull': the account's choices win (after logging in on this phone), so a parent who uses
//   Simple Mode gets it back on a new phone. The language picked on Welcome is kept and saved.
// Without a flag nothing here is waiting, so what the account says is newer: a change made on another
// phone, or by the family member who helps, is taken over.
import { eq } from 'drizzle-orm';
import { readOwnedTypes } from '@sambhal/shared';
import { profiles } from '@/db/schema';
import type { Db } from '@/db/types';
import i18n, { setLanguage } from '@/lib/i18n';
import { localChanged, saveRow } from '@/sync/local';
import { type ThemeChoice, usePrefs } from './store';

/** This phone's time zone: reminders from the server and the monthly summary follow it */
function phoneZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

type ProfileTheme = (typeof profiles.$inferSelect)['theme'];

const toProfileTheme = (t: ThemeChoice): ProfileTheme =>
  t === 'highContrast' ? 'high_contrast' : t;
const fromProfileTheme = (t: ProfileTheme): ThemeChoice =>
  t === 'high_contrast' ? 'highContrast' : t;

/** Asks for this phone's choices to be saved to the profile at the next chance */
export function requestProfilePush(): void {
  usePrefs.getState().setProfileSync('push');
  localChanged();
}

/**
 * Runs a pending push or pull if the profile is on the phone. Returns 'pushed' when a change was
 * queued for sync, 'done' when nothing more is needed, and 'waiting' when the profile hasn't
 * arrived yet (the flag stays for the next sync).
 */
export function applyProfileSync(db: Db, userId: string): 'pushed' | 'done' | 'waiting' {
  const prefs = usePrefs.getState();
  const row = db.select().from(profiles).where(eq(profiles.id, userId)).get();
  // Only when this phone has moved: two phones in two countries would else take turns for ever
  const zone = phoneZone();
  const moved = !!zone && zone !== prefs.timeZone && !!row && row.server_seq > 0;
  if (moved) prefs.setTimeZone(zone);
  const newZone = moved && zone !== row.time_zone ? { time_zone: zone } : {};
  if (!prefs.profileSync) {
    // Not while a new account is being set up: its choices are saved at the end
    if (row && row.server_seq > 0 && prefs.setupDone) {
      if (row.ui_mode !== prefs.uiMode) prefs.setUiMode(row.ui_mode);
      if (row.language !== (prefs.language ?? i18n.language)) setLanguage(row.language);
      if (fromProfileTheme(row.theme) !== prefs.theme) prefs.setTheme(fromProfileTheme(row.theme));
      const owned = readOwnedTypes(row.reminder_defaults.owned_types);
      if (JSON.stringify(owned) !== JSON.stringify(prefs.ownedTypes)) prefs.setOwnedTypes(owned);
    }
    if (!newZone.time_zone) return 'done';
    saveRow(db, 'profiles', { id: userId, ...newZone });
    return 'pushed';
  }
  if (!row || row.server_seq === 0) return 'waiting';

  if (prefs.profileSync === 'pull') {
    prefs.setUiMode(row.ui_mode);
    prefs.setTheme(fromProfileTheme(row.theme));
    prefs.setOwnedTypes(readOwnedTypes(row.reminder_defaults.owned_types));
    if (!prefs.language) setLanguage(row.language);
  }

  // Set up is told by the owned types being there, also when none were picked (features/auth/enter.ts)
  const setUp = prefs.profileSync === 'push' && !('owned_types' in row.reminder_defaults);
  // After a pull only the language can differ (when it was picked on this phone)
  const now = usePrefs.getState();
  const wanted = {
    ui_mode: now.uiMode,
    theme: toProfileTheme(now.theme),
    language: now.language ?? (i18n.language === 'hi' ? 'hi' : 'en'),
    reminder_defaults: { ...row.reminder_defaults, owned_types: now.ownedTypes },
    ...newZone,
    ...(now.givenName ? { display_name: now.givenName } : {}),
  };
  const changed =
    setUp ||
    !!newZone.time_zone ||
    (!!now.givenName && now.givenName !== row.display_name) ||
    wanted.ui_mode !== row.ui_mode ||
    wanted.theme !== row.theme ||
    wanted.language !== row.language ||
    JSON.stringify(readOwnedTypes(row.reminder_defaults.owned_types)) !==
      JSON.stringify(now.ownedTypes);

  now.setProfileSync(null);
  now.setGivenName(null);
  if (!changed) return 'done';
  saveRow(db, 'profiles', { id: userId, ...wanted });
  return 'pushed';
}
