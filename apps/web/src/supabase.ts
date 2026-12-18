import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { site } from './site';

let client: SupabaseClient | null = null;

/** Null when the build has no Supabase project. Nothing is kept in the browser after the page closes. */
export function supabase(): SupabaseClient | null {
  if (!site.supabaseUrl || !site.supabaseKey) return null;
  client ??= createClient(site.supabaseUrl, site.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}
