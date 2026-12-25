import { create } from 'zustand';

export type WaKind = 'warranty' | 'return_window' | 'renewal';
export interface MessageStatus {
  /** `available` is false until the server has an email sender: the app then hides it */
  email: { available: boolean; paid_only?: boolean; address: string | null };
  /** `paid_only`: there, but not on this plan */
  whatsapp: {
    available: boolean;
    paid_only?: boolean;
    /** Tries left, on the free plan */
    left?: number | null;
  };
  digest_on: boolean;
  digest_language: 'en' | 'hi';
  wa_on: boolean;
  wa_kinds: WaKind[];
  linked: boolean;
  phone: string | null;
}

export const useMessages = create<{ status: MessageStatus | null }>(() => ({ status: null }));
