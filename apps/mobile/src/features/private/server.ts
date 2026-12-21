// Extra-private things with the server: the copy of the key locked with the recovery code, and a new
// phone asking another of the person's phones for the key. The server never sees the key itself.
import { supabase } from '@/lib/supabase';
import {
  keyId,
  lockKey,
  matchNumber,
  newAccountKey,
  newPhoneKeys,
  newRecoveryCode,
  receiveKey,
  sendKey,
  unlockKey,
} from './crypto';
import { accountKey, keepKey, randomBytes } from './key';

/** The server's copy, or null before the account has set it up; 'offline' when it couldn't be asked */
export async function serverKey(): Promise<{ locked: string; key_id: string } | null | 'offline'> {
  const { data, error } = await supabase.rpc('private_key_get');
  if (error) return 'offline';
  return (data as { locked: string; key_id: string } | null) ?? null;
}

/** A key and its recovery code, made on this phone: kept only once the code has been checked */
export interface Draft {
  key: Uint8Array;
  code: string;
}
export const newDraft = (): Draft => ({
  key: newAccountKey(randomBytes),
  code: newRecoveryCode(randomBytes),
});

/**
 * Saves the server's copy (locked with the code) and then keeps the key here. 'exists': another phone
 * set it up first, so this phone needs that key instead (the recovery code, or the other phone).
 */
export async function finishSetUp(
  userId: string,
  draft: Draft,
): Promise<'saved' | 'exists' | 'offline'> {
  const locked = lockKey(draft.key, draft.code, userId, randomBytes);
  const { data, error } = await supabase.rpc('private_key_save', {
    locked,
    key_id: keyId(draft.key),
  });
  if (error) return 'offline';
  if ((data as { outcome: string }).outcome !== 'saved') return 'exists';
  await keepKey(userId, draft.key);
  return 'saved';
}

/** On a new phone: the key from the server's copy and the recovery code */
export async function openWithCode(
  userId: string,
  code: string,
): Promise<'opened' | 'wrong' | 'none' | 'offline'> {
  const copy = await serverKey();
  if (copy === 'offline') return 'offline';
  if (!copy) return 'none';
  const key = unlockKey(copy.locked, code, userId);
  if (!key || keyId(key) !== copy.key_id) return 'wrong';
  await keepKey(userId, key);
  return 'opened';
}

export interface KeyRequest {
  id: string;
  public_key: string;
  created_at: string;
}

/** On a new phone: asks the person's other phones. `number` is shown to compare. */
export async function askOtherPhone(): Promise<
  { id: string; number: string; secret: Uint8Array } | 'offline' | 'too_many'
> {
  const mine = newPhoneKeys(randomBytes);
  const { data, error } = await supabase.rpc('key_request_new', { public_key: mine.publicKey });
  if (error) return /too_many/.test(error.message) ? 'too_many' : 'offline';
  return { id: data as string, number: matchNumber(mine.publicKey), secret: mine.secret };
}

/** On the new phone, while it waits: 'opened' once the other phone has answered */
export async function checkAnswer(
  userId: string,
  request: { id: string; secret: Uint8Array },
): Promise<'waiting' | 'opened' | 'declined' | 'expired' | 'offline'> {
  const { data, error } = await supabase.rpc('key_request_get', { request: request.id });
  if (error) return 'offline';
  const a = data as { state: string; answer_public: string | null; answer_box: string | null };
  if (a.state !== 'answered') return a.state as 'waiting' | 'declined' | 'expired';
  const key = receiveKey(request.secret, a.answer_public ?? '', a.answer_box ?? '', userId);
  if (!key) return 'expired';
  await keepKey(userId, key);
  return 'opened';
}

/** On a phone with the key: new phones waiting for it */
export async function openRequests(): Promise<KeyRequest[]> {
  if (!accountKey()) return [];
  const { data, error } = await supabase.rpc('key_requests_open');
  return error ? [] : ((data as KeyRequest[] | null) ?? []);
}

export const requestNumber = (r: KeyRequest) => matchNumber(r.public_key);

export async function approve(userId: string, r: KeyRequest): Promise<boolean> {
  const key = accountKey();
  if (!key) return false;
  const answer = sendKey(key, r.public_key, userId, randomBytes);
  const { data, error } = await supabase.rpc('key_request_answer', {
    request: r.id,
    answer_public: answer.publicKey,
    answer_box: answer.box,
  });
  return !error && data === true;
}

export async function decline(r: KeyRequest): Promise<void> {
  await supabase.rpc('key_request_decline', { request: r.id });
}
