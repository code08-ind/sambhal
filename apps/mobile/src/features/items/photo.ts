// An item's photo (FR-ITEM-1; Designs/Edit item, Item Detail): a document of kind 'photo' that
// items.cover_document_id points to, so it syncs, backs up and is encrypted like a bill.
import { and, eq, isNull } from 'drizzle-orm';
import { dataChanged, useDataVersion } from '@/data/changes';
import { db as appDb } from '@/db/client';
import { documents, local_files } from '@/db/schema';
import type { Db } from '@/db/types';
import { deleteFile } from '@/features/backup/model';
import { addDocument, extFor, findDocumentBySha } from '@/features/capture/documents';
import * as native from '@/features/capture/native';
import { newId } from '@/sync/ids';
import { saveRow } from '@/sync/local';
import { handOverPhoto, type Item } from './model';

/** Taken or picked, not saved yet */
export interface NewPhoto {
  uri: string;
  mime: native.BillMime;
  sha: string;
  bytes: number;
}

/** Null if cancelled. Throws when the camera isn't allowed or the photo can't be read. */
export async function pickItemPhoto(from: 'camera' | 'library'): Promise<NewPhoto | null> {
  const file = await native.pickPhoto(from);
  if (!file) return null;
  const { bytes } = native.fileInfo(file.uri);
  return { uri: file.uri, mime: file.mime, bytes, sha: await native.sha256(file.uri) };
}

type Owner = Pick<Item, 'id' | 'vault_id' | 'cover_document_id'>;

function coverRow(db: Db, coverId: string) {
  return db
    .select({ doc: documents, file: local_files })
    .from(documents)
    .leftJoin(local_files, eq(local_files.document_id, documents.id))
    .where(and(eq(documents.id, coverId), isNull(documents.deleted_at)))
    .get();
}

/** Where the photo is on this phone, or null (none, or only in the backup) */
export function photoUri(db: Db, coverId: string | null): string | null {
  const row = coverId ? coverRow(db, coverId) : undefined;
  if (!row) return null;
  const { doc, file } = row;
  return (
    native.keptFile(`${doc.id}.${extFor(doc.mime_type)}`) ??
    (file?.local_path && native.fileExists(file.local_path) ? file.local_path : null)
  );
}

/** Takes the item's photo away; the file goes with it unless it is another thing's too */
export function removeItemPhoto(db: Db, item: Owner): void {
  const doc = item.cover_document_id ? coverRow(db, item.cover_document_id)?.doc : undefined;
  const only = doc?.kind === 'photo' && doc.item_id === item.id;
  if (only && !handOverPhoto(db, doc.id, item.id)) deleteFile(db, { doc });
  else if (item.cover_document_id) {
    saveRow(db, 'items', { id: item.id, cover_document_id: null });
    dataChanged();
  }
}

export function saveItemPhoto(
  db: Db,
  item: Owner,
  photo: NewPhoto,
  makeId: () => string = newId,
): void {
  // The same picture is never stored twice in a vault (FR-CAP-9): point to the one there is
  const same = findDocumentBySha(db, item.vault_id, photo.sha)?.doc.id;
  if (same && same === item.cover_document_id) return;
  removeItemPhoto(db, item);
  let id = same;
  if (!id) {
    id = makeId();
    addDocument(
      db,
      {
        vaultId: item.vault_id,
        itemId: item.id,
        kind: 'photo',
        sha: photo.sha,
        mime: photo.mime,
        bytes: photo.bytes,
        pages: 1,
        source: 'upload',
        localUri: native.keepFile(photo.uri, `${id}.${extFor(photo.mime)}`),
      },
      id,
    );
  }
  saveRow(db, 'items', { id: item.id, cover_document_id: id });
  dataChanged();
}

// Looked up once for each change of the data: a card that scrolls into view again asks neither the
// database nor the storage
const looked = { db: null as Db | null, version: -1, uris: new Map<string, string | null>() };
function photoAt(version: number, coverId: string | null): string | null {
  if (!coverId) return null;
  if (looked.version !== version || looked.db !== appDb)
    Object.assign(looked, { db: appDb, version, uris: new Map() });
  let uri = looked.uris.get(coverId);
  if (uri === undefined) looked.uris.set(coverId, (uri = photoUri(appDb, coverId)));
  return uri;
}

/** The photo to show for an item; re-read when it is changed or has come from the backup */
export function useItemPhoto(coverId: string | null): string | null {
  // Looked up at every change, but a card is drawn again only when its own photo is another one
  return useDataVersion((s) => photoAt(s.version, coverId));
}
