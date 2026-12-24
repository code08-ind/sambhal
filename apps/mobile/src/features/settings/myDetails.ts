// The person's own details, for documents they send: from their profile, never asked of the server
import { eq } from 'drizzle-orm';
import { useSession } from '@/auth/session';
import { formatPhone } from '@/auth/phoneCode';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import { usePrefs } from '@/prefs/store';

export function myDetails(): { name: string | null; phone: string | null; email: string | null } {
  const user = useSession.getState().session?.user;
  if (!user) return { name: null, phone: null, email: null };
  const saved = db
    .select({ n: profiles.display_name })
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .get()?.n;
  const email = user.email || null;
  // A profile nobody has named is called after the email address: not a name to sign with
  const own = saved && saved !== email?.split('@')[0] ? saved : null;
  return {
    name: usePrefs.getState().givenName ?? own,
    phone: user.phone ? formatPhone(user.phone) : null,
    email,
  };
}
