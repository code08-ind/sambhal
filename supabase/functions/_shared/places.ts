// Service centres near a place, from Google Maps (Places API, Text Search):
// developers.google.com/maps/documentation/places/web-service/text-search
// Google's rules: results may not be kept, and are shown with the words "Google Maps".
import { z } from 'zod';

export interface PlacesConfig {
  key: string;
  /** Searches a month, for everybody together */
  monthlyMax: number;
}

/** Null until there is a key: the app then only opens the maps app */
export function placesConfig(): PlacesConfig | null {
  const key = Deno.env.get('GOOGLE_MAPS_KEY')?.trim();
  const max = Number(Deno.env.get('GOOGLE_MAPS_MONTHLY_MAX') ?? 1000);
  return key ? { key, monthlyMax: Number.isFinite(max) ? max : 1000 } : null;
}

export interface Centre {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat: number;
  lng: number;
  /** Null: the hours aren't known */
  open_now: boolean | null;
  closes_at: string | null;
  opens_at: string | null;
  maps_url: string | null;
  /** Others who must be named beside Google */
  credits: string[];
}

const FIELDS = [
  'id',
  'displayName',
  'shortFormattedAddress',
  'formattedAddress',
  'nationalPhoneNumber',
  'location',
  'businessStatus',
  'currentOpeningHours',
  'googleMapsUri',
  'attributions',
]
  .map((f) => `places.${f}`)
  .join(',');

const text = z.string().trim().min(1).nullish().catch(null);
const place = z.object({
  id: z.string(),
  displayName: z.object({ text: z.string().min(1) }),
  shortFormattedAddress: text,
  formattedAddress: text,
  nationalPhoneNumber: text,
  location: z.object({ latitude: z.number(), longitude: z.number() }),
  businessStatus: z.string().nullish(),
  currentOpeningHours: z
    .object({ openNow: z.boolean().nullish(), nextCloseTime: text, nextOpenTime: text })
    .nullish()
    .catch(null),
  googleMapsUri: z
    .url({ protocol: /^https$/ })
    .nullish()
    .catch(null),
  attributions: z
    .array(z.object({ provider: z.string() }))
    .nullish()
    .catch(null),
});

const letters = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The brand is in the name as whole words, however it is spaced: "Blue Star" and "Bluestar", "L.G." */
export function isNamed(name: string, brand: string): boolean {
  const words = letters(name).split(' ');
  const wanted = letters(brand).replaceAll(' ', '');
  if (!wanted) return false;
  return words.some((_, from) => {
    let run = '';
    for (let i = from; i < words.length && run.length < wanted.length; i++) run += words[i];
    return run === wanted;
  });
}

/** What Google answered, as ours: open for business, and with the brand in the name */
export function toCentres(raw: unknown, brand: string): Centre[] {
  const list = z.object({ places: z.array(z.unknown()).default([]) }).parse(raw).places;
  return list.flatMap((x) => {
    const p = place.safeParse(x);
    if (!p.success) return [];
    const d = p.data;
    if (d.businessStatus && d.businessStatus !== 'OPERATIONAL') return [];
    // Asked for LG, Google also gives shops that mend everything
    if (!isNamed(d.displayName.text, brand)) return [];
    const hours = d.currentOpeningHours;
    return [
      {
        id: d.id,
        name: d.displayName.text,
        address: d.shortFormattedAddress ?? d.formattedAddress ?? null,
        phone: d.nationalPhoneNumber ?? null,
        lat: d.location.latitude,
        lng: d.location.longitude,
        open_now: hours?.openNow ?? null,
        closes_at: hours?.nextCloseTime ?? null,
        opens_at: hours?.nextOpenTime ?? null,
        maps_url: d.googleMapsUri ?? null,
        credits: d.attributions?.map((a) => a.provider) ?? [],
      },
    ];
  });
}

/** Where to look: a rounded position, or a place the person typed */
export type Where = { lat: number; lng: number } | { place: string };

/** Throws when Google can't be asked */
export async function findCentres(
  config: PlacesConfig,
  brand: string,
  where: Where,
  fetcher: typeof fetch = fetch,
): Promise<Centre[]> {
  const near = 'place' in where ? ` in ${where.place}` : '';
  const res = await fetcher('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': config.key,
      'X-Goog-FieldMask': FIELDS,
    },
    body: JSON.stringify({
      textQuery: `${brand} authorised service centre${near}`,
      regionCode: 'IN',
      // Always English: in Hindi the names come as "एलजी", and the brand can't be found in them
      languageCode: 'en',
      pageSize: 20,
      ...('lat' in where
        ? {
            locationBias: {
              circle: { center: { latitude: where.lat, longitude: where.lng }, radius: 30_000 },
            },
          }
        : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`Google Maps answered ${res.status}`);
  }
  return toCentres(await res.json(), brand);
}
