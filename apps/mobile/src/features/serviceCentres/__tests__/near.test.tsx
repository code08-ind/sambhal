import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import i18n from '@/lib/i18n';
import { callFunction } from '@/lib/functions';
import { byDistance, distanceKm, type NearCentre, nearLine } from '../near';
import { NearYou } from '../NearYou';

jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));

const call = jest.mocked(callFunction);
const loc = jest.mocked(Location);
const go = jest.fn(async () => undefined);
const centre = (name: string, lat: number, more: Partial<NearCentre> = {}): NearCentre => ({
  id: name,
  name,
  address: 'Some road',
  phone: '011 0000 0000',
  lat,
  lng: 77.2,
  open_now: null,
  closes_at: null,
  opens_at: null,
  maps_url: 'https://maps.google.com/?cid=1',
  credits: [],
  ...more,
});
const answer = (centres: NearCentre[]) =>
  call.mockImplementation(async () => Response.json({ outcome: 'ok', centres }));
const press = async (name: string | RegExp) =>
  act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const at = (accuracy: number) => {
  loc.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never);
  loc.getLastKnownPositionAsync.mockResolvedValue({
    coords: { latitude: 28.56781, longitude: 77.23456, accuracy },
  } as never);
};

beforeEach(() => jest.clearAllMocks());

it('finds centres near the person, nearest first, and sends only a rough place', async () => {
  at(20);
  answer([centre('LG Far', 28.65), centre('LG Near', 28.58), centre('LG Mumbai', 19)]);
  await render(<NearYou brand="LG" go={go} />);
  expect(loc.requestForegroundPermissionsAsync).not.toHaveBeenCalled(); // not before they tap
  await press('Use my location');
  expect(call).toHaveBeenCalledWith('service-centres-near', 'POST', {
    brand: 'LG',
    language: 'en',
    lat: 28.57,
    lng: 77.23,
  });
  const names = screen.getAllByText(/^LG /).map((n) => n.props.children as string);
  expect(names).toEqual(['LG Near', 'LG Far']);
  expect(screen.getByText(/not checked by us/)).toBeOnTheScreen();
  expect(screen.getByText('Google Maps')).toBeOnTheScreen();
  await press('Call: LG Near');
  expect(go).toHaveBeenLastCalledWith('tel:01100000000');
  await press('On the map: LG Near');
  expect(go).toHaveBeenLastCalledWith('https://maps.google.com/?cid=1');
});

it('without the permission, a typed place works', async () => {
  loc.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as never);
  await render(<NearYou brand="LG" go={go} />);
  await press('Use my location');
  expect(screen.getByText(/can't see where you are/)).toBeOnTheScreen();
  expect(call).not.toHaveBeenCalled();
  answer([centre('LG Pune', 18.5, { credits: ['Somebody'] })]);
  await fireEvent.changeText(screen.getByLabelText('Or type a place'), ' Pune ');
  await press('Find centres');
  expect(call).toHaveBeenCalledWith('service-centres-near', 'POST', {
    brand: 'LG',
    language: 'en',
    place: 'Pune',
  });
  expect(screen.getByText('LG Pune')).toBeOnTheScreen();
  expect(screen.getByText('Google Maps · Somebody')).toBeOnTheScreen();
  expect(screen.queryByText(/ km/)).toBeNull();
});

it.each([
  [{ outcome: 'quota' }, /all the searches/],
  [{ outcome: 'failed' }, /didn't work/],
  [null, /Connect to the internet/],
  [{ outcome: 'ok', centres: [] }, /No LG centre found/],
])('says why there is nothing: %j', async (res, words) => {
  at(20);
  call.mockImplementation(async () => (res ? Response.json(res) : null));
  await render(<NearYou brand="LG" go={go} />);
  await press('Use my location');
  expect(screen.getByText(words)).toBeOnTheScreen();
});

it('writes distance and hours as people say them', () => {
  const t = i18n.getFixedT('en');
  const now = new Date(2026, 11, 20, 15, 0);
  const iso = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
  const line = (more: Partial<NearCentre>, km: number | null, rough = false) =>
    nearLine({ centre: centre('x', 28, more), km }, rough, now, 'en', t);
  expect(line({ open_now: true, closes_at: iso(20, 19) }, 2.44)).toBe(
    '2.4 km · Open until 7:00 pm',
  );
  expect(line({ open_now: true }, 12.6, true)).toBe('about 13 km · Open now');
  expect(line({ open_now: false, opens_at: iso(21, 10) }, null)).toBe(
    'Closed, opens 21 Dec 2026, 10:00 am',
  );
  expect(line({ open_now: false, opens_at: 'nonsense' }, null)).toBe('Closed now');
  expect(line({}, null)).toBe('');
});

it('measures on the globe', () => {
  const delhi = { lat: 28.6139, lng: 77.209 };
  expect(distanceKm(delhi, { lat: 19.076, lng: 72.8777 })).toBeCloseTo(1148, -1);
  expect(distanceKm(delhi, delhi)).toBe(0);
  expect(byDistance([centre('a', 0)], { place: 'x' })).toHaveLength(1);
});
