// GET and POST /service-centres-near (03_API_DESIGN.md section 10.7). GET: is it on. POST { brand,
// language, lat, lng } or { brand, language, place }: that brand's centres there, from Google Maps.
// The phone rounds the position to about a kilometre first. Nothing is kept but the count.
import { logProblem, serve } from '../_shared/log.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { fail, json, newRequestId } from '../_shared/http.ts';
import { findCentres, type PlacesConfig, placesConfig } from '../_shared/places.ts';
import { tooMany } from '../_shared/rate.ts';
import { fieldErrors } from '../_shared/schemas.ts';
import { adminClient, userClient } from '../_shared/supabase.ts';

/** Searches a month for one person */
const EACH = 30;
const common = {
  brand: z.string().trim().min(2).max(60),
  language: z.enum(['en', 'hi']).default('en'),
};
const body = z.union([
  z.object({ ...common, place: z.string().trim().min(2).max(80) }),
  // India and a little around it
  z.object({ ...common, lat: z.number().min(5).max(38), lng: z.number().min(67).max(99) }),
]);

export async function handle(
  req: Request,
  config: PlacesConfig | null,
  admin: () => SupabaseClient = adminClient,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const requestId = newRequestId();
  if (req.method !== 'GET' && req.method !== 'POST') return fail('method_not_allowed', requestId);
  const supabase = userClient(req);
  if (!supabase) return fail('unauthenticated', requestId);
  if (req.method === 'GET') return json({ available: config !== null }, requestId);
  if (!config) return fail('not_found', requestId);
  const over = await tooMany(supabase, 'service-centres-near', requestId);
  if (over) return over;
  const { data: me, error: who } = await supabase.auth.getUser();
  if (who || !me.user) return fail('unauthenticated', requestId);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('invalid_request', requestId, fieldErrors(parsed.error));

  const { data: start, error } = await admin().rpc('places_start', {
    uid: me.user.id,
    each: EACH,
    together: config.monthlyMax,
  });
  if (error) {
    logProblem(requestId, `places_start failed: ${error.code}`);
    return fail('internal', requestId);
  }
  // Refusals the app words itself: 200 with an outcome
  if (start !== 'ok') return json({ outcome: 'quota' }, requestId);
  const { brand, language, ...where } = parsed.data;
  try {
    const centres = await findCentres(config, brand, where, language, fetcher);
    return json({ outcome: 'ok', centres }, requestId);
  } catch (e) {
    // Never the place asked about
    logProblem(requestId, e instanceof Error ? e.message : 'search failed');
    return json({ outcome: 'failed' }, requestId);
  }
}

if (import.meta.main) serve('service-centres-near', (req) => handle(req, placesConfig()));
