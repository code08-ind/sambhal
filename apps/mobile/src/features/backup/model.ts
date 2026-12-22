// Which bills are backed up, waiting, or only on the backup. Plain reads of the phone's database.
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import { documents, items, local_files, renewals, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { type DocumentRow, extFor } from '@/features/capture/documents';
import { deleteKept, fileExists, keptFile } from '@/features/capture/native';
import { rowPrivacy } from '@/features/private/store';
import { deleteRow, saveRow } from '@/sync/local';

export interface FileRow {
  doc: DocumentRow;
  /** The item or renewal it belongs to */
  owner: string | null;
  localUri: string | null;
  attempts: number;
  /** This phone's own record of the upload */
  local: 'pending' | 'uploading' | 'uploaded' | 'failed' | null;
  triedAt: string | null;
  /** Extra private: it must not go up now, as only its encrypted file may (or nobody knows yet) */
  holds: boolean;
}

export const keptName = (d: Pick<DocumentRow, 'id' | 'mime_type'>) =>
  `${d.id}.${extFor(d.mime_type)}`;

/** Every bill of every vault on this phone, newest first */
export function listFiles(db: Db): FileRow[] {
  return db
    .select({ doc: documents, file: local_files, item: items.name, renewal: renewals.title })
    .from(documents)
    .leftJoin(local_files, eq(local_files.document_id, documents.id))
    .leftJoin(items, eq(items.id, documents.item_id))
    .leftJoin(renewals, eq(renewals.id, documents.renewal_id))
    .where(and(isNull(documents.deleted_at), isNull(items.deleted_at), isNull(renewals.deleted_at)))
    .orderBy(desc(documents.created_at))
    .all()
    .map(({ doc, file, item, renewal }) => ({
      doc,
      owner: item ?? renewal,
      localUri:
        keptFile(keptName(doc)) ?? (file && fileExists(file.local_path) ? file.local_path : null),
      attempts: file?.attempts ?? 0,
      local: file?.upload_state ?? null,
      triedAt: file?.updated_at ?? null,
      holds: holdsBack(db, doc),
    }));
}

/**
 * A bill that belongs to a private thing here never goes up as it is, whatever the server says about
 * it: it waits until its row is sealed (its encrypted file goes up then), or until the person has said
 * that the thing was turned off.
 */
export function holdsBack(db: Db, doc: DocumentRow): boolean {
  const state = rowPrivacy(db, 'documents', doc);
  return state === 'held' || (state === 'private' && (!doc.sealed || doc.locked === 1));
}

/** Remembers how an upload or download went */
export function markFile(
  db: Db,
  f: FileRow,
  change: { localUri?: string; state: 'pending' | 'uploaded' | 'failed'; attempts: number },
  now = new Date(),
): void {
  const values = {
    local_path: change.localUri ?? f.localUri ?? '',
    upload_state: change.state,
    attempts: change.attempts,
    updated_at: now.toISOString(),
  };
  db.insert(local_files)
    .values({ document_id: f.doc.id, ...values })
    .onConflictDoUpdate({ target: local_files.document_id, set: values })
    .run();
}

export const GIVE_UP_AFTER = 3;
/** One that kept failing is tried again by itself after this long */
export const TRY_AGAIN_MS = 6 * 3_600_000;

export const hasFailed = (f: Pick<FileRow, 'local' | 'attempts'>) =>
  f.local === 'failed' && f.attempts >= GIVE_UP_AFTER;

/** Bills on this phone the backup doesn't have. The server must know the row first. */
export function toUpload(files: readonly FileRow[], now = new Date(), again = false): FileRow[] {
  return files.filter(
    (f) =>
      f.doc.upload_state !== 'uploaded' &&
      f.localUri !== null &&
      !f.holds &&
      f.doc.server_seq > 0 &&
      (again || !hasFailed(f) || now.getTime() - new Date(f.triedAt ?? 0).getTime() > TRY_AGAIN_MS),
  );
}

const YEAR_MS = 366 * 86_400_000;

/** Bills to download without being asked: those of the last year, or all of them */
export function toDownload(files: readonly FileRow[], keepAll: boolean, now = new Date()) {
  return files.filter(
    (f) =>
      f.doc.upload_state === 'uploaded' &&
      f.localUri === null &&
      // Extra private, and this phone has no key yet: it couldn't be opened
      !f.doc.locked &&
      (keepAll || now.getTime() - new Date(f.doc.created_at).getTime() < YEAR_MS),
  );
}

/** Things the account has (Settings > Backup: "38 things are safe") */
export function safeItems(db: Db): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(isNull(items.deleted_at), sql`${items.server_seq} > 0`))
      .get()?.n ?? 0
  );
}

/** Vaults whose files count towards this person's storage */
export function ownVaults(db: Db, userId: string): Set<string> {
  return new Set(
    db
      .select({ id: vaults.id })
      .from(vaults)
      .where(eq(vaults.owner_id, userId))
      .all()
      .map((v) => v.id),
  );
}

/** "212 MB", "1 GB", "1.4 GB": the same in both languages */
export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${Math.round((n / 1024 ** 3) * 10) / 10} GB`;
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} MB`;
  return `${n > 0 ? Math.max(1, Math.round(n / 1024)) : 0} KB`;
}

/** Deletes one bill or photo, here and from the backup. Its item stays. */
export function deleteFile(
  db: Db,
  f: { doc: Pick<DocumentRow, 'id' | 'mime_type' | 'item_id'> },
): void {
  deleteRow(db, 'documents', f.doc.id);
  const item = f.doc.item_id
    ? db.select().from(items).where(eq(items.id, f.doc.item_id)).get()
    : undefined;
  if (item?.cover_document_id === f.doc.id)
    saveRow(db, 'items', { id: item.id, cover_document_id: null });
  db.delete(local_files).where(eq(local_files.document_id, f.doc.id)).run();
  deleteKept(keptName(f.doc));
  dataChanged();
}
