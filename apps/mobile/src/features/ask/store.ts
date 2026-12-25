import { create } from 'zustand';

export interface AskStatus {
  available: boolean;
  used?: number;
  /** Questions a month */
  limit?: number;
  /** Tries, on the free plan */
  once?: boolean;
}
export const useAsk = create<{ status: AskStatus | null }>(() => ({ status: null }));
/** The same for complaint letters, which have tries of their own */
export const useLetters = create<{ status: AskStatus | null }>(() => ({ status: null }));
