// "Something changed" messages from the server (supabase/migrations/20261224180000_live_changes.sql), so
// a change on one phone or on the website shows here within seconds. They carry no data: the phone syncs.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

let joined = false;
/** Whether messages reach this phone now. While they don't, the timer asks more often. */
export const isLive = () => joined;

// Leaving a channel takes a moment, and until then the same one can't be joined again
let leaving: Promise<unknown> = Promise.resolve();

/** Listens until the function it returns is called. `heard` also runs on joining: for what came before. */
export function listen(userId: string, heard: () => void): () => void {
  let over = false;
  let channel: RealtimeChannel | null = null;
  void leaving
    // The channel is private: the server must know who is asking before it is joined
    .then(() => supabase.realtime.setAuth())
    .catch(() => undefined)
    .then(() => {
      if (over) return;
      channel = supabase
        .channel(`user:${userId}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, heard)
        .subscribe((status) => {
          if (over) return;
          joined = status === 'SUBSCRIBED';
          if (joined) heard();
        });
    });
  return () => {
    over = true;
    joined = false;
    if (channel) leaving = supabase.removeChannel(channel).catch(() => undefined);
  };
}
