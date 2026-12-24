import { useMemo } from 'react';
import { create } from 'zustand';
import { keepSame, useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { type ItemFilters, type ItemSummary, listItems, noFilters } from './model';

// What was read last, by whichever screen
let last: ItemSummary[] = [];
const readItems = (today: string) => (last = keepSame(last, listItems(db, today)));

/** All items with today's status; re-read after any change on the phone or a sync */
export function useItems(): { items: ItemSummary[]; today: string } {
  const version = useDataVersion((s) => s.version);
  const today = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const items = useMemo(() => readItems(today), [version, today]);
  return { items, today };
}

/** The Items list's filters, kept while the app is open (not saved) */
export const useItemFilters = create<{
  filters: ItemFilters;
  setFilters: (f: ItemFilters) => void;
}>((set) => ({ filters: noFilters, setFilters: (filters) => set({ filters }) }));
