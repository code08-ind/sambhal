// Send feedback (FR-SET-6): kept on the phone first, then sent to the server's feedback table, so a
// message written offline isn't lost. The list of what was sent stays on this phone.
import { modelName, osVersion } from 'expo-device';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useSession } from '@/auth/session';
import { fileExists, putFile } from '@/features/capture/native';
import { config } from '@/lib/config';
import { callFunction } from '@/lib/functions';
import i18n from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { newId } from '@/sync/ids';

export type FeedbackKind = 'bug' | 'issue' | 'idea';

export interface FeedbackEntry {
  id: string;
  kind: FeedbackKind;
  message: string;
  replyEmail: string | null;
  language: 'en' | 'hi';
  createdAt: string;
  sent: boolean;
  /** A picture to go with it, until it has gone */
  picture?: Picture | null;
}

export interface Picture {
  uri: string;
  mime: string;
  bytes: number;
  sha: string;
}

interface FeedbackStore {
  entries: FeedbackEntry[];
  add: (e: FeedbackEntry) => void;
  markSent: (id: string) => void;
  /** The messages belong to the account: cleared with it */
  clear: () => void;
}

export const useFeedback = create<FeedbackStore>()(
  persist(
    (set) => ({
      entries: [],
      clear: () => set({ entries: [] }),
      add: (e) => set((s) => ({ entries: [e, ...s.entries].slice(0, 50) })),
      markSent: (id) =>
        set((s) => ({
          entries: s.entries.map((e) => (e.id === id ? { ...e, sent: true, picture: null } : e)),
        })),
    }),
    {
      name: 'sambhal-feedback',
      storage: createJSONStorage(() => ({
        getItem: (key) => Storage.getItemSync(key),
        setItem: (key, value) => Storage.setItemSync(key, value),
        removeItem: (key) => {
          Storage.removeItemSync(key);
        },
      })),
    },
  ),
);

/** What's sent along with the message (and shown on the screen first) */
export function deviceInfo() {
  return {
    app_version: config.appVersion,
    platform: (Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web') as
      'ios' | 'android' | 'web',
    os_version:
      `${Platform.OS === 'android' ? 'Android' : Platform.OS === 'ios' ? 'iOS' : 'Web'} ${osVersion ?? ''}`.trim(),
    device_model: modelName ?? null,
  };
}

/** A short message to the team from another screen (a wrong service number). Sent like any feedback. */
export async function tell(kind: FeedbackKind, message: string): Promise<void> {
  useFeedback.getState().add({
    id: newId(),
    kind,
    message: message.slice(0, 500),
    replyEmail: null,
    language: i18n.language === 'hi' ? 'hi' : 'en',
    createdAt: new Date().toISOString(),
    sent: false,
  });
  await flushFeedback().catch(() => undefined);
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Not a no: the log-in was being renewed, or there were too many (a few pictures a day) */
const later = (status: number) => status >= 500 || [401, 408, 429].includes(status);

/** Puts the picture in the storage. False: try again later (offline). A refusal is the end of it. */
async function sendPicture(e: FeedbackEntry): Promise<boolean> {
  const p = e.picture;
  if (!p || !fileExists(p.uri)) return true;
  const res = await callFunction('feedback-screenshot', 'POST', {
    feedback_id: e.id,
    mime_type: p.mime,
    bytes: p.bytes,
    sha256: p.sha,
  });
  if (!res || later(res.status)) return false;
  if (!res.ok) return true;
  const place = (await res.json()) as { upload_url: string; headers: Record<string, string> };
  const status = await putFile(place.upload_url, place.headers, p.uri, () => undefined);
  return status !== null && !later(status);
}

let last: Promise<unknown> = Promise.resolve();

/** Sends every message not sent yet. Returns how many are still waiting. */
export function flushFeedback(): Promise<number> {
  // One after the other: two syncs in a row would both send the same message
  const next = last.catch(() => undefined).then(flush);
  last = next;
  return next;
}

async function flush(): Promise<number> {
  const userId = useSession.getState().session?.user.id;
  const store = useFeedback.getState();
  const waiting = store.entries.filter((e) => !e.sent);
  if (!userId) return waiting.length;
  const info = deviceInfo();
  let left = 0;
  for (const e of waiting) {
    const { error } = await supabase.from('feedback').insert({
      id: e.id,
      user_id: userId,
      kind: e.kind,
      message: e.message,
      reply_email: e.replyEmail,
      language: e.language,
      ...info,
    });
    // A repeat of a message that already arrived (23505) counts as sent
    const arrived = !error || error.code === '23505';
    if (arrived && (await sendPicture(e).catch(() => false))) store.markSent(e.id);
    else left++;
  }
  return left;
}
