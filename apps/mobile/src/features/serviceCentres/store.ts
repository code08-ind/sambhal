// Brands' service numbers (service_centres), kept on the phone so they work offline. The server gives
// out ones somebody has called, and ones only seen on the brand's own website (then without `verified_at`). Not personal: they stay when the account signs out.
import { shortBrand } from '@sambhal/shared';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { supabase } from '@/lib/supabase';

export interface ServiceCentre {
  id: number;
  brand: string;
  /** Null: for all India */
  city: string | null;
  name: string | null;
  address: string | null;
  phone: string | null;
  /** Digits with the country code */
  whatsapp: string | null;
  url: string | null;
  /** Null: only seen on the brand's website, on `seen_at` */
  verified_at: string | null;
  seen_at?: string | null;
}

export const useServiceCentres = create<{ rows: ServiceCentre[]; checkedAt: number }>()(
  persist((): { rows: ServiceCentre[]; checkedAt: number } => ({ rows: [], checkedAt: 0 }), {
    name: 'sambhal-service-centres',
    storage: createJSONStorage(() => ({
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => {
        Storage.removeItemSync(key);
      },
    })),
  }),
);

const DAY_MS = 86_400_000;

/** Reads them again, at most once a day, or while there are none. Runs with sync; a failure waits for the next one. */
export async function refreshServiceCentres(): Promise<void> {
  const { rows, checkedAt } = useServiceCentres.getState();
  if (rows.length && Date.now() - checkedAt < DAY_MS) return;
  const { data, error } = await supabase.rpc('brand_numbers');
  if (!error) useServiceCentres.setState({ rows: data as ServiceCentre[], checkedAt: Date.now() });
}

const plain = (s: string) => shortBrand(s).toLowerCase();

/** The brand's all-India line */
export const careOf = (rows: readonly ServiceCentre[], brand: string): ServiceCentre | null =>
  rows.find((r) => r.city === null && plain(r.brand) === plain(brand)) ?? null;

/** Brands with a number: those of things at home first, then by name */
export function brandsWithNumbers(
  rows: readonly ServiceCentre[],
  owned: readonly string[],
): string[] {
  const mine = new Set(owned.map(plain));
  const rank = (b: string) => (mine.has(plain(b)) ? 0 : 1);
  return rows
    .filter((r) => r.city === null)
    .map((r) => r.brand)
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Brands we hold a checked number for (read when called, not kept up to date) */
export const knownBrands = () => useServiceCentres.getState().rows.map((r) => r.brand);

export const isTollFree = (phone: string) => /^1800/.test(phone.replace(/\D/g, ''));
export const telUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const webSearchUrl = (brand: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`${brand} customer care number India`)}`;
export const mapsUrl = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
