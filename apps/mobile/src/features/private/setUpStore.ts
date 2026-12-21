// The recovery code being set up: in memory only, from "Set up" to "Finish" (never saved on the phone)
import { create } from 'zustand';
import type { Draft } from './server';

export const useSetUp = create<{ draft: Draft | null; itemId: string | null }>(() => ({
  draft: null,
  itemId: null,
}));

export const clearSetUp = () => useSetUp.setState({ draft: null, itemId: null });
