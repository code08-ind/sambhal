// Centres near a place (service-centres-near). Google's rules: results are shown, never kept. The exact
// position stays on the phone: the server gets it rounded to about a kilometre, and the distances are
// worked out here.
import { formatDate, formatTime, localToday, shortBrand } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import {
  Accuracy,
  getCurrentPositionAsync,
  getLastKnownPositionAsync,
  requestForegroundPermissionsAsync,
} from 'expo-location';
import type { TFunction } from 'i18next';
import { create } from 'zustand';
import { callFunction } from '@/lib/functions';

export interface NearCentre {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat: number;
  lng: number;
  open_now: boolean | null;
  closes_at: string | null;
  opens_at: string | null;
  maps_url: string | null;
  credits: string[];
}
export interface Position {
  lat: number;
  lng: number;
  /** The phone only gave a rough one */
  rough: boolean;
}
export type Where = Position | { place: string };
export type Found =
  { outcome: 'ok'; centres: NearCentre[] } | { outcome: 'quota' | 'failed' | 'offline' };

/** Null until asked; false: the server has no key, and the app only opens the maps app */
export const useNear = create<{ available: boolean | null }>(() => ({ available: null }));
export async function loadNear(): Promise<void> {
  if (useNear.getState().available !== null) return;
  const res = await callFunction('service-centres-near');
  if (res?.ok) useNear.setState((await res.json()) as { available: boolean });
}

const ROUGH_M = 1000;
const TEN_MINUTES = 600_000;

/** Asks for the permission the first time. 'denied': they said no; 'failed': the phone doesn't know. */
export async function whereAmI(): Promise<Position | 'denied' | 'failed'> {
  try {
    if (!(await requestForegroundPermissionsAsync()).granted) return 'denied';
    const p =
      (await getLastKnownPositionAsync({ maxAge: TEN_MINUTES, requiredAccuracy: ROUGH_M })) ??
      (await getCurrentPositionAsync({ accuracy: Accuracy.Balanced }));
    const { latitude, longitude, accuracy } = p.coords;
    return { lat: latitude, lng: longitude, rough: (accuracy ?? 0) > ROUGH_M };
  } catch {
    return 'failed';
  }
}

const round = (n: number) => Math.round(n * 100) / 100;

export async function findNear(brand: string, where: Where, language: Language): Promise<Found> {
  const res = await callFunction('service-centres-near', 'POST', {
    brand: shortBrand(brand),
    language,
    ...('place' in where ? where : { lat: round(where.lat), lng: round(where.lng) }),
  });
  if (!res) return { outcome: 'offline' };
  if (!res.ok) return { outcome: 'failed' };
  return (await res.json()) as Found;
}

/** Kilometres as the crow flies */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Nearest first, and none further than a day's errand. As they came when only a place was typed. */
export function byDistance(
  centres: readonly NearCentre[],
  from: Where,
): { centre: NearCentre; km: number | null }[] {
  if ('place' in from) return centres.map((centre) => ({ centre, km: null }));
  return centres
    .map((centre) => ({ centre, km: distanceKm(from, centre) }))
    .filter((c) => c.km <= 60)
    .sort((a, b) => a.km - b.km);
}

const clock = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "2.4 km · Open until 7:00 pm" */
export function nearLine(
  { centre: c, km }: { centre: NearCentre; km: number | null },
  rough: boolean,
  now: Date,
  language: Language,
  t: TFunction,
): string {
  const at = (iso: string | null) => {
    const d = iso ? new Date(iso) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };
  /** Only the time today; another day by its date */
  const when = (d: Date) =>
    localToday(d) === localToday(now)
      ? formatTime(clock(d), language)
      : `${formatDate(localToday(d), language)}, ${formatTime(clock(d), language)}`;
  const closes = at(c.closes_at);
  const opens = at(c.opens_at);
  const hours =
    c.open_now === null
      ? null
      : c.open_now
        ? closes
          ? t('centres.openUntil', { time: when(closes) })
          : t('centres.openNow')
        : opens
          ? t('centres.opens', { time: when(opens) })
          : t('centres.closed');
  const far =
    km === null
      ? null
      : t(rough ? 'centres.aboutKm' : 'centres.km', {
          km: km < 10 ? Math.round(km * 10) / 10 : Math.round(km),
        });
  return [far, hours].filter(Boolean).join(' · ');
}
