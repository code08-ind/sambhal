// Account actions that need the server: consents (FR-SET-1) and deleting the account (FR-SET-2).
import { useSession } from '@/auth/session';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/prefs/store';

export type ConsentPurpose = 'ai_processing' | 'email_ingest' | 'analytics';
export const consentPurposes: readonly ConsentPurpose[] = [
  'ai_processing',
  'email_ingest',
  'analytics',
];
/** Which privacy notice the user saw when choosing (bump when the notice changes) */
export const NOTICE_VERSION = '2026-12-v2';

/** Latest choice for each purpose from the server; keeps the phone's copy when offline */
export async function loadConsents(): Promise<Partial<Record<ConsentPurpose, boolean>>> {
  const userId = useSession.getState().session?.user.id;
  if (!userId) return usePrefs.getState().consents;
  const { data, error } = await supabase
    .from('consents')
    .select('purpose, granted, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error || !data) return usePrefs.getState().consents;
  const latest: Partial<Record<ConsentPurpose, boolean>> = {};
  for (const row of data as { purpose: ConsentPurpose; granted: boolean }[]) {
    if (latest[row.purpose] === undefined) latest[row.purpose] = row.granted;
  }
  usePrefs.getState().setConsents(latest);
  return latest;
}

/** Records a choice (append-only history). False when it couldn't be saved (offline). */
export async function saveConsent(purpose: ConsentPurpose, granted: boolean): Promise<boolean> {
  const userId = useSession.getState().session?.user.id;
  if (!userId) return false;
  const { error } = await supabase
    .from('consents')
    .insert({ user_id: userId, purpose, granted, notice_version: NOTICE_VERSION });
  if (error) return false;
  usePrefs.getState().setConsents({ ...usePrefs.getState().consents, [purpose]: granted });
  return true;
}

/** Keeps proof of the notice a new user agreed to (DPDP Act). A failure must not stop a sign-up. */
export async function recordSignUpNotice(): Promise<void> {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from('consents').insert({
      user_id: data.user.id,
      purpose: 'account',
      granted: true,
      notice_version: NOTICE_VERSION,
    });
  } catch {
    // offline just after the code was checked: rare, and the log-in itself is on record
  }
}

/** Asks the server to delete the account. True when scheduled. */
export async function requestAccountDeletion(): Promise<boolean> {
  return (await callFunction('account-delete', 'POST', { confirm: 'DELETE' }))?.ok ?? false;
}
