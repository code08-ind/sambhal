// The dashboard keeps up with the phones: the server says "something changed" on the person's own private
// channel (supabase/migrations/20261224180000_live_changes.sql), and the page reads again.
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

/** While the messages don't get through, the page asks by itself */
const ASK_MS = 15_000;
/** Changes made together are read together */
const SOON_MS = 300;

// Leaving a channel takes a moment, and until then the same one can't be joined again
let leaving: Promise<unknown> = Promise.resolve();

/** Runs `changed` on every change, while the page is seen, until the function it returns is called */
export function follow(db: SupabaseClient, userId: string, changed: () => void): () => void {
  let stop: (() => void) | null = null;
  const start = () => {
    let joined = false;
    let over = false;
    let soon: ReturnType<typeof setTimeout> | undefined;
    const heard = () => {
      clearTimeout(soon);
      soon = setTimeout(changed, SOON_MS);
    };
    let channel: RealtimeChannel | null = null;
    void leaving
      .then(() => db.realtime.setAuth()) // private: the server must know who is asking
      .catch(() => undefined)
      .then(() => {
        if (over) return;
        channel = db
          .channel(`user:${userId}`, { config: { private: true } })
          .on('broadcast', { event: 'changed' }, heard)
          .subscribe((status) => {
            if (over) return;
            joined = status === 'SUBSCRIBED';
            if (joined) heard(); // what came before it was joined
          });
      });
    const timer = setInterval(() => !joined && changed(), ASK_MS);
    return () => {
      over = true;
      clearTimeout(soon);
      clearInterval(timer);
      if (channel) leaving = db.removeChannel(channel).catch(() => undefined);
    };
  };
  const seen = () => {
    if (document.visibilityState === 'visible') {
      changed(); // what happened while it wasn't
      stop ??= start();
    } else {
      stop?.();
      stop = null;
    }
  };
  seen();
  document.addEventListener('visibilitychange', seen);
  return () => {
    document.removeEventListener('visibilitychange', seen);
    stop?.();
  };
}
