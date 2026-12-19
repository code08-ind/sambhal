// Nobody gets into an account without the emailed code (docs/Project Notes.md, security check): not by
// signing up with somebody else's address first, and not with a password.
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const visitor = () => createClient(url, anonKey, { auth: { persistSession: false } });

Deno.test('logging in', async (t) => {
  const email = `auth-${crypto.randomUUID()}@example.com`;
  const password = 'chosen-by-somebody-else-1';
  const stranger = visitor();
  const owner = visitor();
  let id = '';
  try {
    await t.step('signing up with an address gives nothing until it is proven', async () => {
      const { data, error } = await stranger.auth.signUp({ email, password });
      assertEquals(error, null);
      assertEquals(data.session, null);
      id = data.user!.id;
    });
    await t.step(
      'its owner gets in with the code; the password chosen earlier does not work',
      async () => {
        const { data, error } = await signIn(admin, owner, email);
        assertEquals(error, null);
        assert(data.session);
        const { data: guess } = await stranger.auth.signInWithPassword({ email, password });
        assertEquals(guess.session, null);
      },
    );
    await t.step('a password set from inside does not work either', async () => {
      await owner.auth.updateUser({ password });
      const { data } = await stranger.auth.signInWithPassword({ email, password });
      assertEquals(data.session, null);
    });
    await t.step('the server says that addresses are confirmed', async () => {
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
      assertEquals((await res.json()).mailer_autoconfirm, false);
    });
  } finally {
    if (id) {
      await admin.from('entitlements').delete().eq('user_id', id);
      await admin.from('vault_members').delete().eq('user_id', id);
      await admin.from('vaults').delete().eq('owner_id', id);
      await admin.auth.admin.deleteUser(id);
    }
  }
});
