// Display preferences, kept on the phone (expo-sqlite key-value store) so they apply before sign-in.
// After sign-in they are also saved to the profile (FR-SET-3, FR-AUTH-2).
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Language } from '@sambhal/shared/i18n';
import type { ThemeName } from '@sambhal/tokens';

export type ThemeChoice = 'system' | ThemeName;
export type UiMode = 'standard' | 'simple';

interface Prefs {
  theme: ThemeChoice;
  /** null until the user picks one; until then the phone's language is used */
  language: Language | null;
  uiMode: UiMode;
  /** Set once the user leaves the Welcome screen */
  onboarded: boolean;
  setTheme: (theme: ThemeChoice) => void;
  setLanguage: (language: Language) => void;
  setUiMode: (mode: UiMode) => void;
  setOnboarded: () => void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: 'system',
      language: null,
      uiMode: 'standard',
      onboarded: false,
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setUiMode: (uiMode) => set({ uiMode }),
      setOnboarded: () => set({ onboarded: true }),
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
