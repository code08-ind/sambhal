// The monthly summary email (FR-REM-6) and reminders on WhatsApp (FR-REM-7): choices kept on the server,
// which does the sending. So these need a connection.
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import { type MessageStatus, useMessages } from './store';

export { useMessages };
export type { MessageStatus, WaKind } from './store';

/** False when it couldn't be read (offline) */
export async function loadMessages(): Promise<boolean> {
  const res = await callFunction('message-settings');
  if (!res?.ok) return false;
  useMessages.setState({ status: (await res.json()) as MessageStatus });
  return true;
}

type Change = Partial<Pick<MessageStatus, 'digest_on' | 'digest_language' | 'wa_on' | 'wa_kinds'>>;
/** Shows the change at once, and takes it back when it couldn't be saved */
export async function changeMessages(change: Change): Promise<boolean> {
  const before = useMessages.getState().status;
  if (!before) return false;
  useMessages.setState({ status: { ...before, ...change } });
  try {
    const { error } = await supabase.rpc('message_prefs_set', { change });
    if (!error) return true;
  } catch {
    // offline
  }
  useMessages.setState({ status: before });
  return false;
}

export async function sendSample(): Promise<'sent' | 'wait' | 'failed'> {
  const res = await callFunction('message-settings', 'POST', { sample: true });
  if (!res?.ok) return 'failed';
  return ((await res.json()) as { outcome: 'sent' | 'wait' | 'failed' }).outcome;
}
