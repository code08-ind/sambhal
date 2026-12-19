import type { SupabaseClient } from '@supabase/supabase-js';

/** Signs a test user in as the emailed code does. There are no passwords (20261219200000_security.sql). */
export async function signIn(admin: SupabaseClient, client: SupabaseClient, email: string) {
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) throw link.error;
  return client.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: 'magiclink',
  });
}
