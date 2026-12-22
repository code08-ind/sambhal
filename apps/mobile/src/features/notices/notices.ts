// News from the team (the server's notices table): a problem, planned work, or a change to the privacy
// policy or terms, which both promise to tell people in the app first. A card on Home until it is over
// or the person has pressed OK.
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { supabase } from '@/lib/supabase';

export interface Notice {
  id: string;
  kind: 'problem' | 'policy' | 'news';
  title_en: string;
  title_hi: string;
  body_en: string;
  body_hi: string;
  /** A page of the website that says more */
  page: 'privacy' | 'terms' | null;
  ends_at: string;
}

interface NoticeStore {
  notices: Notice[];
  checkedAt: number;
  /** Pressed OK on, on this phone */
  read: string[];
}

export const useNotices = create<NoticeStore>()(
  persist((): NoticeStore => ({ notices: [], checkedAt: 0, read: [] }), {
    name: 'sambhal-notices',
    storage: createJSONStorage(() => ({
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => {
        Storage.removeItemSync(key);
      },
    })),
  }),
);

/** What to show now: not over, not read; a problem first */
export function current(s: Pick<NoticeStore, 'notices' | 'read'>, now = Date.now()): Notice[] {
  const rank = { problem: 0, policy: 1, news: 2 };
  return s.notices
    .filter((n) => !s.read.includes(n.id) && new Date(n.ends_at).getTime() > now)
    .sort((a, b) => rank[a.kind] - rank[b.kind]);
}

export const markRead = (id: string) =>
  useNotices.setState((s) => ({ read: [id, ...s.read].slice(0, 100) }));

const CHECK_EVERY_MS = 30 * 60_000;

/** Reads the notices, at most every half hour. Quiet when offline: the last ones stay. */
export async function checkNotices(): Promise<void> {
  if (Date.now() - useNotices.getState().checkedAt < CHECK_EVERY_MS) return;
  try {
    const { data, error } = await supabase
      .from('notices')
      .select('id, kind, title_en, title_hi, body_en, body_hi, page, ends_at')
      .order('starts_at', { ascending: false })
      .limit(5);
    if (!error) useNotices.setState({ notices: data as Notice[], checkedAt: Date.now() });
  } catch {
    // Offline
  }
}
