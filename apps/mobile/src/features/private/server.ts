// Extra-private things with the server: the copy of the key locked with the recovery code, and a new
// phone asking another of the person's phones for the key. The server never sees the key itself.
import { supabase } from '@/lib/supabase';
import {
  commitmentOf,
  type Exchange,
  keyId,
  lockKey,
  matchNumber,
  newAccountKey,
  newPhoneKeys,
  newRecoveryCode,
  offerKeys,
  type PhoneHalf,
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
  commitment: string;
  offer_public: string | null;
  public_key: string | null;
  nonce: string | null;
  created_at: string;
}

/** The new phone's side of one request (crypto.ts: commit, then reveal) */
export interface Asking extends PhoneHalf {
  id: string;
  /** The offer it saw, once there is one: the number comes from it, and the answer must match it */
  offer?: { publicKey: string; nonce: string };
}

/** On a new phone: asks the person's other phones, sending only its commitment */
export async function askOtherPhone(): Promise<Asking | 'offline' | 'too_many'> {
  const mine = newPhoneKeys(randomBytes);
  const { data, error } = await supabase.rpc('key_request_new', { commitment: mine.commitment });
  if (error) return /too_many/.test(error.message) ? 'too_many' : 'offline';
  return { id: data as string, secret: mine.secret, publicKey: mine.publicKey, nonce: mine.nonce };
}

const exchangeOf = (a: Asking): Exchange => ({
  newPublic: a.publicKey,
  newNonce: a.nonce,
  oldPublic: a.offer!.publicKey,
  oldNonce: a.offer!.nonce,
});

export type AskState =
  | { is: 'waiting' }
  | { is: 'compare'; number: string }
  | { is: 'opened' }
  | { is: 'declined' | 'expired' | 'offline' | 'wrong' };

/**
 * On the new phone, while it waits: once a phone with the key has made its offer, reveals this
 * phone's key and shows the number; then takes the answer. `fits` checks the key that came: it must
 * be the account's (its id) and open what this phone has locked, or it isn't kept ('wrong').
 */
export async function checkAnswer(
  userId: string,
  request: Asking,
  fits: (key: Uint8Array) => boolean,
): Promise<AskState> {
  const { data, error } = await supabase.rpc('key_request_get', { request: request.id });
  if (error) return { is: 'offline' };
  const a = data as {
    state: string;
    offer_public: string | null;
    offer_nonce: string | null;
    answer_box: string | null;
  };
  if (a.state === 'declined' || a.state === 'expired') return { is: a.state };
  if (a.state === 'waiting' || !a.offer_public || !a.offer_nonce) return { is: 'waiting' };
  // The offer is fixed by the first look: a different one later is somebody else's
  request.offer ??= { publicKey: a.offer_public, nonce: a.offer_nonce };
  if (request.offer.publicKey !== a.offer_public || request.offer.nonce !== a.offer_nonce)
    return { is: 'wrong' };
  if (a.state === 'offered') {
    const { error: e } = await supabase.rpc('key_request_reveal', {
      request: request.id,
      public_key: request.publicKey,
      nonce: request.nonce,
    });
    if (e) return { is: 'offline' };
  }
  const number = matchNumber(exchangeOf(request));
  if (a.state !== 'answered' || !a.answer_box) return { is: 'compare', number };
  const key = receiveKey(request, exchangeOf(request), a.answer_box, userId);
  const copy = key ? await serverKey() : null;
  if (copy === 'offline') return { is: 'offline' };
  if (!key || !copy || keyId(key) !== copy.key_id || !fits(key)) return { is: 'wrong' };
  await keepKey(userId, key);
  return { is: 'opened' };
}

/** On a phone with the key: new phones waiting for it */
export async function openRequests(): Promise<KeyRequest[]> {
  if (!accountKey()) return [];
  const { data, error } = await supabase.rpc('key_requests_open');
  return error ? [] : ((data as KeyRequest[] | null) ?? []);
}

/** This phone's offers, by request: only the phone that made one can answer it */
const offers = new Map<string, PhoneHalf>();

export type Approval =
  | { is: 'skip' } // another phone of the person took it on
  | { is: 'waiting' } // offered: the new phone hasn't revealed its key yet
  | { is: 'compare'; number: string; exchange: Exchange }
  | { is: 'refused' }; // what it revealed isn't what it committed to: turned down

/** On a phone with the key: takes a request on (the offer), and once revealed, the number to compare */
export async function takeRequest(r: KeyRequest): Promise<Approval> {
  let mine = offers.get(r.id);
  if (!r.offer_public) {
    mine = offerKeys(randomBytes);
    const { data, error } = await supabase.rpc('key_request_offer', {
      request: r.id,
      offer_public: mine.publicKey,
      offer_nonce: mine.nonce,
    });
    if (error || data !== true) return { is: 'skip' };
    offers.set(r.id, mine);
    return { is: 'waiting' };
  }
  if (!mine || mine.publicKey !== r.offer_public) return { is: 'skip' };
  if (!r.public_key || !r.nonce) return { is: 'waiting' };
  if (commitmentOf(r.public_key, r.nonce) !== r.commitment) {
    await decline(r);
    return { is: 'refused' };
  }
  const exchange: Exchange = {
    newPublic: r.public_key,
    newNonce: r.nonce,
    oldPublic: mine.publicKey,
    oldNonce: mine.nonce,
  };
  return { is: 'compare', number: matchNumber(exchange), exchange };
}

/** After the person said the numbers match */
export async function approve(userId: string, r: KeyRequest, exchange: Exchange): Promise<boolean> {
  const key = accountKey();
  const mine = offers.get(r.id);
  if (!key || !mine) return false;
  const box = sendKey(key, mine, exchange, userId, randomBytes);
  const { data, error } = await supabase.rpc('key_request_answer', {
    request: r.id,
    answer_box: box,
  });
  offers.delete(r.id);
  return !error && data === true;
}

export async function decline(r: KeyRequest): Promise<void> {
  offers.delete(r.id);
  await supabase.rpc('key_request_decline', { request: r.id });
}
