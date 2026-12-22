// Extra-private things (Stitch Batch 8; 03_API_DESIGN.md section 14): the cryptography, with no app
// imports, so the local-stack tests use the same code. Audited, pure-JavaScript primitives from @noble.
//
// - Every account that turns it on has one random 32-byte key. It stays on the account's phones (secure
//   storage). The server keeps a copy locked with the recovery code, which only the person has.
// - The recovery code is 24 Crockford base32 characters (120 random bits), shown as six groups of four.
//   So many possible codes can't be guessed, and a slow key-stretching step would add nothing.
// - Rows: the private columns as JSON, sealed with XChaCha20-Poly1305 and a random nonce. The row's
//   table and id are bound in, so the server can't move a sealed value to another row.
// - Files: each file has its own key, made from the account key and the file's own fingerprint. The
//   same file always gives the same bytes, so a phone can always work out what the server should have,
//   and a key is only ever used for one file (so its nonce can be fixed).
// - A new phone: either the recovery code, or another of the person's phones hands the key over with
//   X25519. Both phones show a number made from the new phone's public key, to compare.
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export type RandomBytes = (n: number) => Uint8Array;

const VERSION = 'v1';
const NONCE = 24;
const KEY = 32;

// --- Recovery code ------------------------------------------------------------------------------

/** Crockford base32: no I, L, O or U, so it is hard to misread or mistype */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_GROUPS = 6;
const CODE_CHARS = 24;
const CODE_BYTES = 15;

/** A new recovery code: "K7QM 2XVP 9RTD H4WN C8FJ 3RYS" */
export function newRecoveryCode(random: RandomBytes): string {
  return formatCode(encode32(random(CODE_BYTES)));
}

export const codeGroups = (code: string): string[] => normaliseCode(code).match(/.{1,4}/g) ?? [];

export function formatCode(code: string): string {
  return codeGroups(code).join(' ');
}

/** What was typed, as the code's 24 characters: spaces and dashes go, and O, I and L are read as 0, 1, 1 */
export function normaliseCode(typed: string): string {
  return typed.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function isCompleteCode(typed: string): boolean {
  const c = normaliseCode(typed);
  return c.length === CODE_CHARS && [...c].every((ch) => ALPHABET.includes(ch));
}

function encode32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

function decode32(code: string): Uint8Array | null {
  const c = normaliseCode(code);
  if (!isCompleteCode(c)) return null;
  const out = new Uint8Array(CODE_BYTES);
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const ch of c) {
    value = (value << 5) | ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out[i++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return out;
}

// --- Text encoding ------------------------------------------------------------------------------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >>> 18) & 63]! + B64[(n >>> 12) & 63]!;
    if (i + 1 < bytes.length) out += B64[(n >>> 6) & 63]!;
    if (i + 2 < bytes.length) out += B64[n & 63]!;
  }
  return out;
}

export function fromBase64(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const ch of text) {
    value = ((value << 6) | B64.indexOf(ch)) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      out[i++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return out;
}

const textDecoder = new TextDecoder();

// --- Sealing ------------------------------------------------------------------------------------

function sealBytes(key: Uint8Array, plain: Uint8Array, aad: string, random: RandomBytes): string {
  const nonce = random(NONCE);
  const box = xchacha20poly1305(key, nonce, utf8ToBytes(aad)).encrypt(plain);
  return `${VERSION}.${toBase64(concatBytes(nonce, box))}`;
}

/** Null when it can't be opened: another key, another row, or changed on the way */
function openBytes(key: Uint8Array, sealed: string, aad: string): Uint8Array | null {
  const [version, body] = sealed.split('.');
  if (version !== VERSION || !body) return null;
  const all = fromBase64(body);
  if (!all || all.length < NONCE + 16) return null;
  try {
    return xchacha20poly1305(key, all.subarray(0, NONCE), utf8ToBytes(aad)).decrypt(
      all.subarray(NONCE),
    );
  } catch {
    return null;
  }
}

const subkey = (key: Uint8Array, purpose: string) =>
  hkdf(sha256, key, undefined, utf8ToBytes(`sambhal ${purpose} ${VERSION}`), KEY);

/** A new account key */
export const newAccountKey = (random: RandomBytes) => random(KEY);

/** The account key locked with the recovery code, for the server to keep */
export function lockKey(
  accountKey: Uint8Array,
  code: string,
  userId: string,
  random: RandomBytes,
): string {
  const bytes = decode32(code);
  if (!bytes) throw new Error('not a recovery code');
  return sealBytes(recoveryKey(bytes, userId), accountKey, `recovery:${userId}`, random);
}

/** The account key, or null when the code is wrong (or the copy isn't this account's) */
export function unlockKey(locked: string, code: string, userId: string): Uint8Array | null {
  const bytes = decode32(code);
  if (!bytes) return null;
  const key = openBytes(recoveryKey(bytes, userId), locked, `recovery:${userId}`);
  return key?.length === KEY ? key : null;
}

const recoveryKey = (codeBytes: Uint8Array, userId: string) =>
  hkdf(sha256, codeBytes, utf8ToBytes(userId), utf8ToBytes(`sambhal recovery ${VERSION}`), KEY);

/** A row's private columns, sealed. `table` and `id` are bound in. */
export function sealRow(
  accountKey: Uint8Array,
  table: string,
  id: string,
  fields: Record<string, unknown>,
  random: RandomBytes,
): string {
  return sealBytes(
    subkey(accountKey, 'rows'),
    utf8ToBytes(JSON.stringify(fields)),
    `${table}:${id}`,
    random,
  );
}

export function openRow(
  accountKey: Uint8Array,
  table: string,
  id: string,
  sealed: string,
): Record<string, unknown> | null {
  const plain = openBytes(subkey(accountKey, 'rows'), sealed, `${table}:${id}`);
  if (!plain) return null;
  try {
    const value: unknown = JSON.parse(textDecoder.decode(plain));
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

// --- Files --------------------------------------------------------------------------------------

const fileKey = (accountKey: Uint8Array, plainSha256: string) =>
  hkdf(sha256, subkey(accountKey, 'files'), undefined, utf8ToBytes(plainSha256.toLowerCase()), KEY);
const FILE_NONCE = new Uint8Array(NONCE); // one key per file, so a fixed nonce is safe

/** The same file always gives the same bytes (see the top of this file) */
export function sealFile(accountKey: Uint8Array, plain: Uint8Array): Uint8Array {
  const sum = sha256Hex(plain);
  return xchacha20poly1305(fileKey(accountKey, sum), FILE_NONCE, utf8ToBytes('file')).encrypt(
    plain,
  );
}

/** Null when it isn't this file sealed with this key */
export function openFile(
  accountKey: Uint8Array,
  sealed: Uint8Array,
  plainSha256: string,
): Uint8Array | null {
  try {
    const plain = xchacha20poly1305(
      fileKey(accountKey, plainSha256),
      FILE_NONCE,
      utf8ToBytes('file'),
    ).decrypt(sealed);
    return sha256Hex(plain) === plainSha256.toLowerCase() ? plain : null;
  } catch {
    return null;
  }
}

export const sha256Hex = (bytes: Uint8Array) => bytesToHex(sha256(bytes));

// --- Handing the key to a new phone -------------------------------------------------------------
//
// Commit, then reveal, as in Bluetooth's numeric comparison. 1. The new phone sends only a commitment:
// a hash of its public key and a random value. 2. The phone with the key sends its own public key and
// random value (the offer). 3. The new phone reveals its key and value; the other phone checks them
// against the commitment. Both screens then show a number made from all four. Somebody in between
// (the server too) must commit to a key of its own before it sees the other side's random value, so
// it can't steer the two numbers to match: one chance in a million per try, and ten tries an hour.

const NONCE_BYTES = 16;

/** One phone's half of the exchange: its secret stays on it */
export interface PhoneHalf {
  secret: Uint8Array;
  publicKey: string;
  nonce: string;
}

function half(random: RandomBytes): PhoneHalf {
  const secret = random(KEY);
  return {
    secret,
    publicKey: toBase64(x25519.getPublicKey(secret)),
    nonce: toBase64(random(NONCE_BYTES)),
  };
}

export const commitmentOf = (publicKey: string, nonce: string) =>
  toBase64(sha256(utf8ToBytes(`sambhal commit ${VERSION}.${publicKey}.${nonce}`)));

/** The new phone's half, and the commitment it sends first */
export function newPhoneKeys(random: RandomBytes): PhoneHalf & { commitment: string } {
  const h = half(random);
  return { ...h, commitment: commitmentOf(h.publicKey, h.nonce) };
}

/** The half of the phone that has the key (the offer) */
export const offerKeys = (random: RandomBytes): PhoneHalf => half(random);

/** What both phones saw: the new phone's key and value, and the offer's */
export interface Exchange {
  newPublic: string;
  newNonce: string;
  oldPublic: string;
  oldNonce: string;
}

const transcript = (x: Exchange) => `${x.newPublic}.${x.newNonce}.${x.oldPublic}.${x.oldNonce}`;

/** The number both phones show, from all four parts. If they match, nobody is in between. */
export function matchNumber(x: Exchange): string {
  const n = sha256(utf8ToBytes(`sambhal match ${VERSION}.${transcript(x)}`));
  // 32 bits, so the remainder is as good as even (the bias is under one in four thousand)
  const value = (((n[0]! << 24) | (n[1]! << 16) | (n[2]! << 8) | n[3]!) >>> 0) % 1_000_000;
  const s = String(value).padStart(6, '0');
  return `${s.slice(0, 3)} ${s.slice(3)}`;
}

const transferKey = (shared: Uint8Array, x: Exchange) =>
  hkdf(sha256, shared, utf8ToBytes(transcript(x)), utf8ToBytes(`sambhal transfer ${VERSION}`), KEY);

const isKey = (k: string) => fromBase64(k)?.length === KEY;

/** On the phone that has the key, once the person said the numbers match: the key, for that phone only */
export function sendKey(
  accountKey: Uint8Array,
  offer: PhoneHalf,
  x: Exchange,
  userId: string,
  random: RandomBytes,
): string {
  if (!isKey(x.newPublic) || x.oldPublic !== offer.publicKey) throw new Error('not this exchange');
  const shared = x25519.getSharedSecret(offer.secret, fromBase64(x.newPublic)!);
  return sealBytes(transferKey(shared, x), accountKey, `transfer:${userId}`, random);
}

/** On the new phone: the account key from the answer, or null */
export function receiveKey(
  mine: PhoneHalf,
  x: Exchange,
  box: string,
  userId: string,
): Uint8Array | null {
  if (!isKey(x.oldPublic) || x.newPublic !== mine.publicKey) return null;
  try {
    const shared = x25519.getSharedSecret(mine.secret, fromBase64(x.oldPublic)!);
    const got = openBytes(transferKey(shared, x), box, `transfer:${userId}`);
    return got?.length === KEY ? got : null;
  } catch {
    return null;
  }
}

/** A short fingerprint of the account key, to tell two keys apart without showing either */
export const keyId = (accountKey: Uint8Array) => bytesToHex(subkey(accountKey, 'id')).slice(0, 16);
