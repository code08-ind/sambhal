import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * The signed-in user's id from the bearer token, or null for signed-out callers (no token, or the
 * public anon key). The gateway has already checked the token's signature (verify_jwt); the database
 * checks it again, since every query runs as this user.
 */
export function callerId(req: Request): string | null {
  const auth = req.headers.get('Authorization');
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    return claims.role === 'authenticated' && typeof claims.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

/**
 * A client that acts as the caller (their JWT), so row-level security applies to every query
 * (03_API_DESIGN.md section 3). Returns null for signed-out callers.
 */
export function userClient(req: Request): SupabaseClient | null {
  if (!callerId(req)) return null;
  const auth = req.headers.get('Authorization')!;
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be set');
  return createClient(url, key, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A client with full access, for work no user token covers. Check who is asking first. */
export function adminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Postgres "insufficient privilege", raised by the sync functions when nobody is signed in */
export const PG_FORBIDDEN = '42501';
