// When to re-read the device database. Screens read with plain synchronous queries; this counter
// goes up after every local write and every sync, and a screen re-runs its query when it changes.
import { localToday } from '@sambhal/shared';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

export const useDataVersion = create<{ version: number }>(() => ({ version: 0 }));

/** Call after changing data on the phone (local writes, sync) */
export function dataChanged(): void {
  useDataVersion.setState((s) => ({ version: s.version + 1 }));
}

/** Milliseconds until the next local midnight */
function msToMidnight(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/**
 * Today's date ('YYYY-MM-DD'), updated at midnight and when the app comes back to the screen, so
 * covered / expiring / expired is worked out afresh every day (FR-ITEM-5).
 */
export function useToday(): string {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => setToday(localToday());
    let timer = setTimeout(function tick() {
      refresh();
      timer = setTimeout(tick, msToMidnight() + 1000);
    }, msToMidnight() + 1000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return today;
}
