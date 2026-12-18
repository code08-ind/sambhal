// Bills the user forwarded to Sambhal by email (FR-CAP-6) or on WhatsApp (FR-CAP-10). The server
// keeps them in forwarded_bills until they are reviewed; this is the phone's copy, so the list shows
// offline. A choice made offline (saved, discarded) waits here and goes out with the next sync.
import { type BillFields, readBill } from '@sambhal/shared';
import Storage from 'expo-sqlite/kv-store';
import { Linking } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useSession } from '@/auth/session';
import type { Db } from '@/db/types';
import { type CaptureDraft, captureFile, captureText } from '@/features/capture/draft';
import { type BillMime, downloadBill } from '@/features/capture/native';
import { callFunction, functionRequest } from '@/lib/functions';
import { supabase } from '@/lib/supabase';

export interface ForwardedBill {
  id: string;
  channel: 'whatsapp' | 'email';
  title: string | null;
  body: string | null;
  file_name: string | null;
  mime_type: BillMime | null;
  received_at: string;
}

export interface ForwardingStatus {
  /** False until Sambhal's WhatsApp number exists: everything about WhatsApp is hidden */
  available: boolean;
  /** Sambhal's number, digits */
  number: string | null;
  linked: boolean;
  /** The user's number; null when WhatsApp doesn't share it (they use a username) */
  phone: string | null;
  linked_at: string | null;
  used: number;
  /** Null: no limit */
  limit: number | null;
  /** The user's forwarding address, once they turned it on. Missing in a status saved by an older app. */
  email?: { available: boolean; address: string | null };
}

/** Can bills be forwarded at all yet? */
export const canForward = (s: ForwardingStatus | null) =>
  !!s && (s.available || !!s.email?.available);
export const forwardingOn = (s: ForwardingStatus | null) => !!s && (s.linked || !!s.email?.address);

interface Mark {
  state: 'saved' | 'discarded';
  item_id: string | null;
}

interface ForwardingStore {
  status: ForwardingStatus | null;
  bills: ForwardedBill[];
  marks: Record<string, Mark>;
  /** WhatsApp was opened to link; look for the link when the app comes back */
  linking: boolean;
  /** On sign-out */
  clear: () => void;
}

const empty = { status: null, bills: [], marks: {}, linking: false };

export const useForwarding = create<ForwardingStore>()(
  persist((set) => ({ ...empty, clear: () => set(empty) }), {
    name: 'sambhal-forwarding',
    storage: createJSONStorage(() => ({
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => {
        Storage.removeItemSync(key);
      },
    })),
  }),
);

const currentUser = () => useSession.getState().session?.user.id ?? null;

/** Asks the server about the link and this month's use. False when offline. */
export async function loadForwardingStatus(): Promise<boolean> {
  const userId = currentUser();
  const res = await callFunction('whatsapp-link');
  if (!res?.ok) return false;
  const status = (await res.json()) as ForwardingStatus;
  if (currentUser() !== userId) return false; // signed out meanwhile
  useForwarding.setState({ status });
  return true;
}

/** Sends waiting choices, then reads the bills still to review. False when offline. */
export async function syncForwarded(): Promise<boolean> {
  const userId = currentUser();
  if (!userId) return false;
  for (const [id, mark] of Object.entries(useForwarding.getState().marks)) {
    const { error } = await supabase.from('forwarded_bills').update(mark).eq('id', id);
    if (error) return false;
    if (currentUser() !== userId) return false;
    useForwarding.setState((s) => {
      const { [id]: _, ...marks } = s.marks;
      return { marks };
    });
  }
  const { data, error } = await supabase
    .from('forwarded_bills')
    .select('id, channel, title, body, file_name, mime_type, received_at')
    .eq('state', 'new')
    .order('received_at', { ascending: false })
    .limit(100);
  if (error || !data || currentUser() !== userId) return false;
  // A choice made while this was loading still counts
  const { marks } = useForwarding.getState();
  useForwarding.setState({ bills: (data as ForwardedBill[]).filter((b) => !marks[b.id]) });
  return true;
}

/** Takes a bill off the list: saved as an item, or discarded */
export function markForwarded(id: string, state: Mark['state'], itemId: string | null = null) {
  useForwarding.setState((s) => ({
    bills: s.bills.filter((b) => b.id !== id),
    marks: { ...s.marks, [id]: { state, item_id: itemId } },
  }));
  void syncForwarded().catch(() => undefined);
}

/** Opens WhatsApp with a one-time code typed in; the user taps Send. False when it couldn't. */
export async function connectWhatsApp(): Promise<boolean> {
  const res = await callFunction('whatsapp-link', 'POST');
  if (!res?.ok) return false;
  const { open_url } = (await res.json()) as { open_url: string };
  try {
    await Linking.openURL(open_url);
  } catch {
    return false;
  }
  useForwarding.setState({ linking: true });
  return true;
}

/** Makes the user's forwarding address (or, with `fresh`, a new one instead). False when offline. */
export async function getEmailAddress(fresh = false): Promise<boolean> {
  if (!currentUser()) return false;
  const { error } = await supabase.rpc('forwarding_address', { fresh });
  return !error && (await loadForwardingStatus());
}

export async function unlinkWhatsApp(): Promise<boolean> {
  const userId = currentUser();
  if (!userId) return false;
  const { error } = await supabase.from('whatsapp_links').delete().eq('user_id', userId);
  if (error) return false;
  useForwarding.setState((s) => ({
    status: s.status && { ...s.status, linked: false, phone: null, linked_at: null },
  }));
  return true;
}

/** '919876543210' -> '+91 98••• ••210' */
export function maskPhone(phone: string): string {
  const india = /^91(\d{2})\d{5}(\d{3})$/.exec(phone);
  return india
    ? `+91 ${india[1]}••• ••${india[2]}`
    : `+${phone.slice(0, 3)}•••••${phone.slice(-3)}`;
}

/** '918000000000' -> '+91 80000 00000' */
export const showPhone = (phone: string) =>
  phone.replace(/^91(\d{5})(\d{5})$/, '+91 $1 $2').replace(/^(?=\d)/, '+');

/** What the message itself says about the bill, before the file is opened */
export const messageFields = (bill: ForwardedBill): BillFields => {
  const fields = bill.body ? readBill(bill.body) : {};
  // In a chat message the first line is rarely the shop's name: keep only shops we know
  if (fields.store?.confidence === 'low') delete fields.store;
  return fields;
};

/** The bill ready for Check details. 'gone': WhatsApp no longer has the file; 'offline': try again. */
export async function openForwarded(
  db: Db,
  vaultId: string,
  bill: ForwardedBill,
): Promise<CaptureDraft | 'gone' | 'offline'> {
  const said = messageFields(bill);
  if (!bill.mime_type) {
    return { ...captureText(bill.body ?? '', said, bill.channel), forwardedId: bill.id };
  }
  const req = await functionRequest(`forwarded-file?id=${bill.id}`);
  if (!req) return 'offline';
  const file = await downloadBill(req.url, req.headers, bill.id, bill.mime_type);
  if (file === 'gone' || file === 'offline') return file;
  const draft = await captureFile(
    db,
    vaultId,
    { ...file, name: bill.file_name ?? file.name },
    bill.channel,
  );
  const fields = { ...said, ...draft.fields };
  return {
    ...draft,
    fields,
    read: Object.keys(fields).length ? 'read' : draft.read,
    forwardedId: bill.id,
  };
}
