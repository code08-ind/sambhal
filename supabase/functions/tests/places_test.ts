// Service centres nearby, with a stand-in for Google Maps.
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { isNamed, toCentres } from '../_shared/places.ts';
import { handle } from '../service-centres-near/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const place = (name: string, more = {}) => ({
  id: name,
  displayName: { text: name, languageCode: 'en' },
  shortFormattedAddress: 'Lajpat Nagar, New Delhi',
  nationalPhoneNumber: '011 0000 0000',
  location: { latitude: 28.57, longitude: 77.24 },
  businessStatus: 'OPERATIONAL',
  currentOpeningHours: { openNow: true, nextCloseTime: '2026-12-20T13:30:00Z' },
  googleMapsUri: 'https://maps.google.com/?cid=1',
  ...more,
});

Deno.test('only open places of that brand', () => {
  const got = toCentres(
    {
      places: [
        place('LG Service Centre'),
        place('LG Closed', { businessStatus: 'CLOSED_PERMANENTLY' }),
        place('Sharma Repairs'),
        place('Algae Cleaners'), // "lg" inside another word
        { id: 'broken' },
        place('L.G. / LG Electronics', {
          currentOpeningHours: null,
          googleMapsUri: 'javascript:alert(1)',
          attributions: [{ provider: 'Somebody', providerUri: 'https://x' }],
        }),
      ],
    },
    'lg',
  );
  assertEquals(
    got.map((c) => c.name),
    ['LG Service Centre', 'L.G. / LG Electronics'],
  );
  assertEquals([got[0]!.open_now, got[0]!.closes_at], [true, '2026-12-20T13:30:00Z']);
  assertEquals([got[1]!.open_now, got[1]!.maps_url, got[1]!.credits], [null, null, ['Somebody']]);
  assertEquals(toCentres({}, 'LG'), []);
});

Deno.test('the brand in a name, however it is spaced', () => {
  for (const [name, brand] of [
    ['Bluestar Service Center', 'Blue Star'],
    ['One Plus Service Centre', 'OnePlus'],
    ['L.G. Care', 'LG'],
    ['Eureka Forbes - Aquaguard', 'eureka forbes'],
  ] as const)
    assert(isNamed(name, brand), name);
  for (const [name, brand] of [
    ['Algae Cleaners', 'LG'],
    ['Star Repairs', 'Blue Star'],
    ['Sonya Electronics', 'Sony'],
    ['Anything', '...'],
  ] as const)
    assert(!isNamed(name, brand), name);
});

Deno.test('service-centres-near', async (t) => {
  const email = `near-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const userId = made.data.user.id;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const token = session.data.session!.access_token;
  let sent: Record<string, unknown>[] = [];
  let status = 200;
  const google = ((_u: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Promise.resolve(Response.json({ places: [place('LG Service Centre')] }, { status }));
  }) as unknown as typeof fetch;
  const call = async (
    method: string,
    body?: unknown,
    on = true,
    auth = token,
    monthlyMax = 1e9,
  ) => {
    const res = await handle(
      new Request('http://x/', {
        method,
        headers: { Authorization: `Bearer ${auth}` },
        body: body ? JSON.stringify(body) : undefined,
      }),
      on ? { key: 'k', monthlyMax } : null,
      () => admin,
      google,
    );
    return { status: res.status, body: await res.json() };
  };
  const here = { brand: 'LG', lat: 28.57, lng: 77.24 };
  try {
    await t.step('is off without a key, and checks who asks', async () => {
      assertEquals((await call('GET', undefined, false)).body, { available: false });
      assertEquals((await call('GET')).body, { available: true });
      assertEquals((await call('POST', here, false)).status, 404);
      assertEquals((await call('POST', here, true, anonKey)).status, 401);
      assertEquals((await call('POST', { ...here, lat: 51.5 })).status, 400);
      assertEquals((await call('POST', { brand: 'LG' })).status, 400);
      assertEquals(sent.length, 0);
    });
    await t.step('asks near a position, or in a place', async () => {
      const { body } = await call('POST', here);
      assertEquals([body.outcome, body.centres.length], ['ok', 1]);
      assert(JSON.stringify(sent[0]).includes('"latitude":28.57'));
      await call('POST', { brand: 'LG', place: 'Pune', language: 'hi' });
      assertEquals(sent[1]!.textQuery, 'LG authorised service centre in Pune');
      assertEquals([sent[1]!.languageCode, sent[1]!.locationBias], ['en', undefined]);
    });
    await t.step('has an end, for one person and for all', async () => {
      assertEquals((await call('POST', here, true, token, 1)).body.outcome, 'quota');
      await admin
        .from('usage_counters')
        .update({ value: 30 })
        .eq('user_id', userId)
        .eq('metric', 'places');
      sent = [];
      assertEquals((await call('POST', here)).body.outcome, 'quota');
      assertEquals(sent.length, 0);
      await admin.from('usage_counters').delete().eq('user_id', userId);
    });
    await t.step('says when Google didn’t answer', async () => {
      status = 403;
      assertEquals((await call('POST', here)).body, { outcome: 'failed' });
    });
  } finally {
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
