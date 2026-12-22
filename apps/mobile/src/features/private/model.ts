// Extra-private things on this phone, with the key: making one private (its bills' encrypted files
// worked out first), preparing bills added later, and opening what arrived locked
// (03_API_DESIGN.md section 14). The database side is in store.ts.
import { and, eq, isNull, sql } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import { documents, items, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { listFiles } from '@/features/backup/model';
import { readBytes } from '@/features/capture/native';
import { sealFile, sha256Hex } from './crypto';
import { accountKey, randomBytes } from './key';
import type { RowCodec } from './rows';
import {
  dbCodec,
  markPrivate,
  opensLocked,
  openLockedWith,
  queueReadable,
  queueUnsealed,
  rowIsPrivate,
  rowsOf,
  turnOffPrivate as turnOff,
} from './store';

export { itemIsPrivate, leavesPrivate, paperIds, rowIsPrivate, rowPrivacy } from './store';

type Row = Record<string, unknown>;

/** For the sync engine */
export const syncCodec = (db: Db): RowCodec => dbCodec(db, accountKey, randomBytes);

/** Private things on this phone (live ones) */
export function privateCount(db: Db): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(sql`${items.sealed} is not null`, isNull(items.deleted_at)))
      .get()?.n ?? 0
  );
}

/** Private things this phone can't open yet (it has no key) */
export function lockedCount(db: Db): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(eq(items.locked, 1), isNull(items.deleted_at)))
      .get()?.n ?? 0
  );
}

/** Only a thing in someone's own vault can be private */
export function canBePrivate(db: Db, itemId: string): boolean {
  const r = db
    .select({ kind: vaults.kind })
    .from(items)
    .innerJoin(vaults, eq(vaults.id, items.vault_id))
    .where(eq(items.id, itemId))
    .get();
  return r?.kind === 'personal';
}

/** Works out a bill's encrypted file: the same every time (crypto.ts), so it isn't kept */
async function cipherOf(key: Uint8Array, uri: string): Promise<{ sha256: string; bytes: number }> {
  const sealed = sealFile(key, await readBytes(uri));
  return { sha256: sha256Hex(sealed), bytes: sealed.length };
}

export type MakePrivateResult = 'done' | 'no_key' | 'not_own' | 'files_missing';

/**
 * Makes a thing private: its bills' encrypted files are worked out first (each bill must be on this
 * phone), then the thing and everything that belongs to it go to the outbox, to be sealed as they sync.
 */
export async function makePrivate(db: Db, itemId: string): Promise<MakePrivateResult> {
  const key = accountKey();
  if (!key) return 'no_key';
  if (!canBePrivate(db, itemId)) return 'not_own';
  const rows = rowsOf(db, itemId);
  const files = new Map(listFiles(db).map((f) => [f.doc.id, f.localUri]));
  const docs = rows.filter((r) => r.table === 'documents');
  const ciphers = new Map<string, { sha256: string; bytes: number }>();
  for (const { row } of docs) {
    const uri = files.get(String(row.id));
    if (!uri) return 'files_missing';
    ciphers.set(String(row.id), await cipherOf(key, uri));
  }
  markPrivate(db, itemId, ciphers);
  dataChanged();
  return 'done';
}

/**
 * Bills added to a private thing after it was made private, on this phone: their encrypted files are
 * worked out before they can sync (until then the sync engine leaves them waiting).
 */
export async function prepareBills(db: Db): Promise<number> {
  const key = accountKey();
  if (!key) return 0;
  const waiting = db
    .select()
    .from(documents)
    .where(and(isNull(documents.cipher_sha256), isNull(documents.deleted_at)))
    .all()
    .filter((d) => rowIsPrivate(db, 'documents', d as Row));
  if (!waiting.length) return 0;
  const files = new Map(listFiles(db).map((f) => [f.doc.id, f.localUri]));
  let done = 0;
  for (const d of waiting) {
    const uri = files.get(d.id);
    if (!uri) continue;
    const c = await cipherOf(key, uri);
    db.update(documents)
      .set({ cipher_sha256: c.sha256, cipher_bytes: c.bytes })
      .where(eq(documents.id, d.id))
      .run();
    done++;
  }
  return done;
}

/** Are these bills on this phone, once fetched if need be? */
export async function allHere(
  db: Db,
  docIds: readonly string[],
  bringHere: (ids: readonly string[]) => Promise<boolean>,
): Promise<boolean> {
  const missing = () => {
    const here = new Set(listFiles(db).flatMap((f) => (f.localUri ? [f.doc.id] : [])));
    return docIds.filter((id) => !here.has(id));
  };
  const away = missing();
  return !away.length || ((await bringHere(away)) && !missing().length);
}

/**
 * Turns it off: everything goes back to the server readable, and the bills are sent again as they are.
 * Each bill must be on this phone first (brought from the backup if it can be): the backup holds only
 * the encrypted file, and once the row says readable no phone could fetch it or send it again.
 */
export async function turnOffPrivate(
  db: Db,
  itemId: string,
  /** Fetches bills from the backup (backup/engine.ts bringHere) */
  bringHere: (ids: readonly string[]) => Promise<boolean>,
): Promise<'done' | 'files_missing'> {
  const docIds = rowsOf(db, itemId)
    .filter((r) => r.table === 'documents')
    .map((r) => String(r.row.id));
  if (!(await allHere(db, docIds, bringHere))) return 'files_missing';
  turnOff(db, itemId);
  dataChanged();
  return 'done';
}

/**
 * After a pull: rows of private things that came readable go out sealed, and rows still sealed of a
 * thing turned off here go back readable. Only with the key.
 */
export function sealLateRows(db: Db): number {
  if (!accountKey()) return 0;
  const here = new Set(listFiles(db).flatMap((f) => (f.localUri ? [f.doc.id] : [])));
  return queueUnsealed(db) + queueReadable(db, (id) => here.has(id));
}

/** A key from another phone is the account's only if it opens all this phone has locked */
export const keyFits = (db: Db, key: Uint8Array): boolean => opensLocked(db, key);

/** Once this phone has the key: opens what arrived locked */
export function openLocked(db: Db): number {
  const opened = openLockedWith(db, syncCodec(db));
  if (opened) dataChanged();
  return opened;
}
