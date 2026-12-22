// Extra-private things with the server: the copy of the key locked with the recovery code, and a new
// phone asking another of the person's phones for the key. The server never sees the key itself.
import Storage from 'expo-sqlite/kv-store';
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
export interface KeyCopy {
  locked: string;
  key_id: string;
  /** Locked with codes replaced in the last week, which still work */
  older?: string[];
}
export async function serverKey(): Promise<KeyCopy | null | 'offline'> {
  const { data, error } = await supabase.rpc('private_key_get');
  if (error) return 'offline';
  return (data as KeyCopy | null) ?? null;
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

/** A new recovery code for the key this phone has. The key itself stays the same. */
export const renewDraft = (): Draft | null => {
  const key = accountKey();
  return key && { key, code: newRecoveryCode(randomBytes) };
};

/**
 * Replaces the server's copy with one locked with the new code; the old code works for 7 more days.
 * 'sign_in': the person must have signed in within the last 10 minutes.
 */
export async function finishRenew(
  userId: string,
  draft: Draft,
): Promise<'saved' | 'sign_in' | 'too_many' | 'other_key' | 'offline'> {
  const { data, error } = await supabase.rpc('private_key_renew', {
    locked: lockKey(draft.key, draft.code, userId, randomBytes),
    key_id: keyId(draft.key),
  });
  if (error) return 'offline';
  return (data as { outcome: 'saved' | 'sign_in' | 'too_many' | 'other_key' }).outcome;
}

/** On a new phone: the key from the server's copy and the recovery code */
export async function openWithCode(
  userId: string,
  code: string,
): Promise<'opened' | 'wrong' | 'none' | 'offline'> {
  const copy = await serverKey();
  if (copy === 'offline') return 'offline';
  if (!copy) return 'none';
  const key = [copy.locked, ...(copy.older ?? [])]
    .map((locked) => unlockKey(locked, code, userId))
    .find((k) => k && keyId(k) === copy.key_id);
  if (!key) return 'wrong';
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
  /** When it asked, by this phone's clock */
  at: number;
  /** The offer it saw, once there is one: the number comes from it, and the answer must match it */
  offer?: { publicKey: string; nonce: string };
}

/** On a new phone: asks the person's other phones, sending only its commitment */
export async function askOtherPhone(): Promise<Asking | 'offline' | 'too_many'> {
  const mine = newPhoneKeys(randomBytes);
  const { data, error } = await supabase.rpc('key_request_new', { commitment: mine.commitment });
  if (error) return /too_many/.test(error.message) ? 'too_many' : 'offline';
  const { secret, publicKey, nonce } = mine;
  return { id: data as string, at: Date.now(), secret, publicKey, nonce };
}

const exchangeOf = (a: Asking): Exchange => ({
  newPublic: a.publicKey,
  newNonce: a.nonce,
  oldPublic: a.offer!.publicKey,
  oldNonce: a.offer!.nonce,
});

/** Requests last 10 minutes; each phone counts for itself, as the server could keep one open */
const LASTS_MS = 10 * 60_000;
const over = (at: number) => {
  const age = Date.now() - at;
  return age < 0 || age > LASTS_MS;
};

export type AskState =
  | { is: 'waiting' }
  /** The number to compare; `key` once the other phone has sent it. Not kept here yet. */
  | { is: 'compare'; number: string; key: Uint8Array | null }
  | { is: 'declined' | 'expired' | 'offline' | 'wrong' };

/**
 * On the new phone, while it waits: once a phone with the key has made its offer, reveals this
 * phone's key and shows the number; then takes the answer. `fits` checks the key that came: it must
 * be the account's (its id) and open what this phone has locked ('wrong' otherwise). Those checks
 * can't tell a key the server made up when nothing is locked here yet, so the caller keeps the key
 * (keepKey) only after the person has said that both phones show the number.
 */
export async function checkAnswer(
  userId: string,
  request: Asking,
  fits: (key: Uint8Array) => boolean,
): Promise<AskState> {
  if (over(request.at)) return { is: 'expired' };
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
  if (a.state !== 'answered' || !a.answer_box) return { is: 'compare', number, key: null };
  const key = receiveKey(request, exchangeOf(request), a.answer_box, userId);
  const copy = key ? await serverKey() : null;
  if (copy === 'offline') return { is: 'offline' };
  if (!key || !copy || keyId(key) !== copy.key_id || !fits(key)) return { is: 'wrong' };
  return { is: 'compare', number, key };
}

/** On a phone with the key: new phones waiting for it. Null when it couldn't ask. */
export async function openRequests(): Promise<KeyRequest[] | null> {
  if (!accountKey()) return [];
  const { data, error } = await supabase.rpc('key_requests_open');
  return error ? null : ((data as KeyRequest[] | null) ?? []);
}

/**
 * The one offer this phone has open. Each offer is one try at a matching number for somebody in
 * between (one in a million), so there is only ever one, made because the person tapped, and few an hour.
 */
let live: { request: string; at: number; half: PhoneHalf } | null = null;

const OFFERS = 'sambhal-key-offers';
const OFFERS_AN_HOUR = 5;

/** Counts an offer, or says that there were too many in the last hour. Kept when the app restarts. */
function mayOffer(): boolean {
  const now = Date.now();
  let past: number[] = [];
  try {
    past = JSON.parse(Storage.getItemSync(OFFERS) ?? '[]') as number[];
  } catch {
    // Unreadable: start again
  }
  // One "in the future" was made before the clock was set back: it counts
  past = past.filter((t) => t > now - 3_600_000);
  if (past.length >= OFFERS_AN_HOUR) return false;
  Storage.setItemSync(OFFERS, JSON.stringify([...past, now]));
  return true;
}

/** After the person said that they are setting up a phone right now: takes the request on */
export async function offerTo(r: KeyRequest): Promise<'offered' | 'gone' | 'too_many'> {
  live = null;
  if (!mayOffer()) return 'too_many';
  const half = offerKeys(randomBytes);
  const { data, error } = await supabase.rpc('key_request_offer', {
    request: r.id,
    offer_public: half.publicKey,
    offer_nonce: half.nonce,
  });
  if (error || data !== true) return 'gone';
  live = { request: r.id, at: Date.now(), half };
  return 'offered';
}

export type Approval =
  | { is: 'gone' } // over, or another phone's
  | { is: 'waiting' } // offered: the new phone hasn't revealed its key yet
  | { is: 'compare'; number: string; exchange: Exchange }
  | { is: 'refused' }; // what it revealed isn't what it committed to: turned down

/** On a phone with the key that made the offer: the number to compare, once the new phone revealed its key */
export async function checkOffer(r: KeyRequest): Promise<Approval> {
  if (live && over(live.at)) live = null;
  const mine = live?.request === r.id ? live.half : null;
  if (!mine || mine.publicKey !== r.offer_public) return { is: 'gone' };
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
  const mine = live?.request === r.id && !over(live.at) ? live.half : null;
  live = null;
  if (!key || !mine) return false;
  const box = sendKey(key, mine, exchange, userId, randomBytes);
  const { data, error } = await supabase.rpc('key_request_answer', {
    request: r.id,
    answer_box: box,
  });
  return !error && data === true;
}

/** From either phone: nothing is sent */
export async function decline(r: Pick<KeyRequest, 'id'>): Promise<void> {
  if (live?.request === r.id) live = null;
  await supabase.rpc('key_request_decline', { request: r.id });
}
