// Display preferences, kept on the phone (expo-sqlite key-value store) so they apply before sign-in.
// After sign-in they are also saved to the profile (FR-SET-3, FR-AUTH-2).
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { OwnedType } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import type { ThemeName } from '@sambhal/tokens';

export type ThemeChoice = 'system' | ThemeName;
export type UiMode = 'standard' | 'simple';
/** What to do with the account's profile after the next sync (see prefs/profile.ts) */
export type ProfileSync = 'push' | 'pull' | null;

/** App lock (Settings - App lock): minutes away before it locks again */
export type LockAfter = 0 | 1 | 5 | 15;
export interface AppLock {
  enabled: boolean;
  after: LockAfter;
  /** Hide the screen in recent apps and block screenshots */
  hideInRecents: boolean;
}

/** Off until somebody turns it on, for each account: signing out turns it off again */
const NO_LOCK: AppLock = { enabled: false, after: 5, hideInRecents: true };

interface Prefs {
  theme: ThemeChoice;
  /** null until the user picks one; until then the phone's language is used */
  language: Language | null;
  uiMode: UiMode;
  /** Whose data is on this phone (auth/account.ts) */
  accountId: string | null;
  /** Set once the user leaves the Welcome screen */
  onboarded: boolean;
  /** Set when the signed-in account has finished (or skipped) Choose mode to Allow notifications */
  setupDone: boolean;
  /** Picked on What do you own (FR-AUTH-4); also saved on the profile */
  ownedTypes: OwnedType[];
  /** The notification permission has been asked for once (FR-AUTH-5) */
  notificationsAsked: boolean;
  /** Typed on "What should we call you?", until the profile has it */
  givenName: string | null;
  profileSync: ProfileSync;
  /** The phone's time zone as last saved to the profile */
  timeZone: string | null;
  appLock: AppLock;
  /** Consents as last saved (FR-SET-1), so the screen shows them offline */
  consents: Partial<Record<'ai_processing' | 'email_ingest' | 'analytics', boolean>>;
  /** Text size step for Simple Mode's "Make text bigger" (0 = normal) */
  textBoost: 0 | 1 | 2;
  setAccountId: (id: string) => void;
  setAppLock: (change: Partial<AppLock>) => void;
  setConsents: (c: Prefs['consents']) => void;
  setTextBoost: (n: 0 | 1 | 2) => void;
  setTheme: (theme: ThemeChoice) => void;
  setLanguage: (language: Language) => void;
  setUiMode: (mode: UiMode) => void;
  setOnboarded: () => void;
  setSetupDone: (done: boolean) => void;
  setOwnedTypes: (types: OwnedType[]) => void;
  setNotificationsAsked: () => void;
  setGivenName: (name: string | null) => void;
  setProfileSync: (next: ProfileSync) => void;
  setTimeZone: (zone: string) => void;
  /** On sign-out: forget what belongs to the account, keep the phone's display choices */
  resetAccount: () => void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: 'system',
      language: null,
      uiMode: 'standard',
      accountId: null,
      onboarded: false,
      setupDone: false,
      ownedTypes: [],
      notificationsAsked: false,
      givenName: null,
      profileSync: null,
      timeZone: null,
      appLock: NO_LOCK,
      consents: {},
      textBoost: 0,
      setAccountId: (accountId) => set({ accountId }),
      setAppLock: (change) => set((s) => ({ appLock: { ...s.appLock, ...change } })),
      setConsents: (consents) => set({ consents }),
      setTextBoost: (textBoost) => set({ textBoost }),
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setUiMode: (uiMode) => set({ uiMode }),
      setOnboarded: () => set({ onboarded: true }),
      setSetupDone: (setupDone) => set({ setupDone }),
      setOwnedTypes: (ownedTypes) => set({ ownedTypes }),
      setNotificationsAsked: () => set({ notificationsAsked: true }),
      setGivenName: (givenName) => set({ givenName }),
      setProfileSync: (profileSync) => set({ profileSync }),
      setTimeZone: (timeZone) => set({ timeZone }),
      resetAccount: () =>
        set({
          accountId: null,
          setupDone: false,
          ownedTypes: [],
          givenName: null,
          profileSync: null,
          timeZone: null,
          consents: {},
          appLock: NO_LOCK,
        }),
    }),
    {
      name: 'sambhal-prefs',
      version: 1,
      // Synchronous reads, so saved choices apply on the first frame (no flash of the wrong theme or language)
      storage: createJSONStorage(() => ({
        getItem: (key) => Storage.getItemSync(key),
        setItem: (key, value) => Storage.setItemSync(key, value),
        removeItem: (key) => {
          Storage.removeItemSync(key);
        },
      })),
    },
  ),
);
