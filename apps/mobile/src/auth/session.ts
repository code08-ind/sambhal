// The signed-in session, for routing and sync.
import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { report } from '@/lib/monitoring';
import { supabase } from '@/lib/supabase';

interface SessionState {
  session: Session | null;
  /** False until the saved session has been read from secure storage */
  ready: boolean;
}

export const useSession = create<SessionState>(() => ({ session: null, ready: false }));

let started = false;
let queue: Promise<void> = Promise.resolve();

/**
 * Reads the saved session and follows sign-in, refresh and sign-out. Call once at start-up.
 * `claim` runs before a newly signed-in user is shown anything, to clear another account's data.
 */
export function startSessionListener(claim: (userId: string) => Promise<void>): void {
  // One at a time, in order. Never call supabase from here: it waits for this.
  const apply = (session: Session | null) =>
    (queue = queue.then(async () => {
      const id = session?.user.id;
      if (id && id !== useSession.getState().session?.user.id) {
        try {
          await claim(id);
        } catch (e) {
          report(e, 'changing account');
          // Better signed out than one account inside another's data
          useSession.setState({ session: null, ready: true });
          return;
        }
      }
      useSession.setState({ session, ready: true });
    }));
  if (started) return;
  started = true;
  void supabase.auth.getSession().then(({ data }) => apply(data.session));
  supabase.auth.onAuthStateChange((_event, session) => apply(session));
}

let refreshed = 0;
/**
 * An email, phone or Google account added or changed on another device: this phone's copy of the account
 * would say so only when its login is renewed, up to an hour later. For the screens that show it.
 */
export async function refreshAccount(): Promise<void> {
  if (!useSession.getState().session || Date.now() - refreshed < 30_000) return;
  refreshed = Date.now();
  try {
    await supabase.auth.refreshSession();
  } catch {
    // offline: what the phone has
  }
}
