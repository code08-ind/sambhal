// Account actions that need the server: consents (FR-SET-1) and deleting the account (FR-SET-2).
import { useSession } from '@/auth/session';
import { config, functionsUrl } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/prefs/store';

export type ConsentPurpose = 'ai_processing' | 'email_ingest' | 'analytics';
export const consentPurposes: readonly ConsentPurpose[] = [
  'ai_processing',
  'email_ingest',
  'analytics',
];
/** Which privacy notice the user saw when choosing (bump when the notice changes) */
export const NOTICE_VERSION = '2026-12-v1';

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

/** Asks the server to delete the account. True when scheduled. */
export async function requestAccountDeletion(): Promise<boolean> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) return false;
  try {
    const res = await fetch(`${functionsUrl()}/account-delete`, {
      method: 'POST',
      headers: {
        apikey: config.supabaseKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
