import { create } from 'zustand';

export interface AskStatus {
  available: boolean;
  used?: number;
  /** Questions a month */
  limit?: number;
}
export const useAsk = create<{ status: AskStatus | null }>(() => ({ status: null }));
