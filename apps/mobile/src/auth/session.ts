// The signed-in session, for routing and sync.
import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';

interface SessionState {
  session: Session | null;
  /** False until the saved session has been read from secure storage */
  ready: boolean;
}

export const useSession = create<SessionState>(() => ({ session: null, ready: false }));

let started = false;

/** Reads the saved session and follows sign-in, refresh and sign-out. Call once at start-up. */
export function startSessionListener(): void {
  if (started) return;
  started = true;
  void supabase.auth
    .getSession()
    .then(({ data }) => useSession.setState({ session: data.session, ready: true }));
  supabase.auth.onAuthStateChange((_event, session) =>
    useSession.setState({ session, ready: true }),
  );
}
