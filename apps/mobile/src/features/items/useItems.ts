import { useMemo } from 'react';
import { create } from 'zustand';
import { keepSame, useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { type ItemFilters, type ItemSummary, listItems, noFilters } from './model';

// What was read last, by whichever screen
let last: ItemSummary[] = [];
let lastFor = '';
/**
 * One read for all the screens that draw together after a change. Not kept longer: a screen opened later
 * reads for itself.
 */
export function readItems(version: number, today: string): ItemSummary[] {
  const key = `${version} ${today}`;
  if (key !== lastFor) {
    last = keepSame(last, listItems(db, today));
    lastFor = key;
    setTimeout(() => (lastFor = ''), 0);
  }
  return last;
}

/** All items with today's status; re-read after any change on the phone or a sync */
export function useItems(): { items: ItemSummary[]; today: string } {
  const version = useDataVersion((s) => s.version);
  const today = useToday();
  const items = useMemo(() => readItems(version, today), [version, today]);
  return { items, today };
}

/** The Items list's filters, kept while the app is open (not saved) */
export const useItemFilters = create<{
  filters: ItemFilters;
  setFilters: (f: ItemFilters) => void;
}>((set) => ({ filters: noFilters, setFilters: (filters) => set({ filters }) }));
