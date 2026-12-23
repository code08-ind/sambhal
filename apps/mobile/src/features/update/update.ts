// Update available (FR-SET-7): the newest release for this platform is read from the server's
// app_releases table. A newer one shows a notification once per version (outside quiet hours) and
// a card at the top of Settings; one below the minimum supported version shows "Please update".
// Over-the-air updates (expo-updates) join this once the EAS account exists.
import { fromStamp, inQuietHours, localStamp } from '@sambhal/shared';
import Storage from 'expo-sqlite/kv-store';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

export const ANDROID_ID = 'com.roznio.sambhal';

/** -1, 0 or 1, comparing '1.2.10' and '1.2.9' as numbers */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export interface Release {
  latest: string;
  minSupported: string;
  notesEn: string;
  notesHi: string;
  storeUrl: string | null;
}

interface UpdateState {
  release: Release | null;
  checkedAt: number;
  /** The version a notification was already shown for */
  notifiedVersion: string | null;
  setRelease: (r: Release | null) => void;
  setNotified: (v: string) => void;
}

export const useUpdate = create<UpdateState>()(
  persist(
    (set) => ({
      release: null,
      checkedAt: 0,
      notifiedVersion: null,
      setRelease: (release) => set({ release, checkedAt: Date.now() }),
      setNotified: (notifiedVersion) => set({ notifiedVersion }),
    }),
    {
      name: 'sambhal-update',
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

export const currentVersion = () => config.appVersion;

export type UpdateState2 = 'none' | 'available' | 'required';

export function updateState(release: Release | null, current = currentVersion()): UpdateState2 {
  if (!release) return 'none';
  if (compareVersions(current, release.minSupported) < 0) return 'required';
  return compareVersions(release.latest, current) > 0 ? 'available' : 'none';
}

const CHECK_EVERY_MS = 6 * 3_600_000;

/** Reads the newest release (at most every 6 hours unless forced). Quiet when offline. */
export async function checkForUpdate(force = false): Promise<Release | null> {
  const s = useUpdate.getState();
  if (!force && Date.now() - s.checkedAt < CHECK_EVERY_MS) return s.release;
  if (Platform.OS === 'web') return s.release;
  try {
    const { data, error } = await supabase
      .from('app_releases')
      .select('latest_version, min_supported_version, notes_en, notes_hi, store_url')
      .eq('platform', Platform.OS)
      .maybeSingle();
    if (error) return s.release;
    const release: Release | null = data
      ? {
          latest: data.latest_version,
          minSupported: data.min_supported_version,
          notesEn: data.notes_en,
          notesHi: data.notes_hi,
          storeUrl: data.store_url,
        }
      : null;
    s.setRelease(release);
    return release;
  } catch {
    return s.release;
  }
}

/**
 * When to show the "update ready" notification: now, or when quiet hours end. Returns a local
 * stamp ('YYYY-MM-DDTHH:MM') or null for "now".
 */
export function notifyAt(now: Date, quietStart: string, quietEnd: string): string | null {
  const stamp = localStamp(now);
  if (!inQuietHours(stamp.slice(11), quietStart, quietEnd)) return null;
  // The next time quiet hours end: later today, or tomorrow morning
  const today = `${stamp.slice(0, 10)}T${quietEnd}`;
  if (today > stamp) return today;
  return localStamp(new Date(fromStamp(today).getTime() + 86_400_000));
}

/** Opens the store page for Sambhal */
export async function openStore(release: Release | null): Promise<boolean> {
  const urls = [
    release?.storeUrl,
    Platform.OS === 'android' ? `market://details?id=${ANDROID_ID}` : null,
    `https://play.google.com/store/apps/details?id=${ANDROID_ID}`,
  ].filter((u): u is string => !!u);
  for (const u of urls) {
    try {
      await Linking.openURL(u);
      return true;
    } catch {
      // try the next one
    }
  }
  return false;
}
