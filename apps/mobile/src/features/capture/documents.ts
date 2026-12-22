// Bill files as rows (02_DB_DESIGN.md: documents, local_files). A document row syncs at once with
// upload_state 'pending'; the file itself stays in the app's storage (local_files) until file backup
// (features/backup) has sent it; the server then says 'uploaded'.
import { and, asc, eq, isNull } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import { documents, items, local_files, renewals } from '@/db/schema';
import type { Db } from '@/db/types';
import { newId } from '@/sync/ids';
import { saveRow } from '@/sync/local';
import { type BillMime, keptFile } from './native';

export type DocumentRow = typeof documents.$inferSelect;
export type DocumentSource = DocumentRow['source'];

const ext: Record<BillMime, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
export const extFor = (mime: string) => ext[mime as BillMime] ?? 'bin';

/** The vault an item or renewal is in: its bills go there too */
export function vaultOfOwner(db: Db, owner: Pick<DocumentOwner, 'kind' | 'id'>): string | null {
  const t = owner.kind === 'item' ? items : renewals;
  return db.select({ v: t.vault_id }).from(t).where(eq(t.id, owner.id)).get()?.v ?? null;
}

/** The same file already kept in this vault (FR-CAP-9: never stored twice), with its item */
export function findDocumentBySha(db: Db, vaultId: string, sha: string) {
  const doc = db
    .select()
    .from(documents)
    .where(
      and(eq(documents.vault_id, vaultId), eq(documents.sha256, sha), isNull(documents.deleted_at)),
    )
    .get();
  if (!doc) return null;
  const item = doc.item_id
    ? (db
        .select()
        .from(items)
        .where(and(eq(items.id, doc.item_id), isNull(items.deleted_at)))
        .get() ?? null)
    : null;
  return { doc, item };
}

export interface NewDocument {
  vaultId: string;
  /** The item or the renewal (a policy PDF, a PUC certificate; FR-REN-4) it belongs to */
  itemId?: string | null;
  renewalId?: string | null;
  sha: string;
  mime: BillMime;
  bytes: number;
  pages: number;
  source: DocumentSource;
  /** Where the file is kept on this phone */
  localUri: string;
  kind?: DocumentRow['kind'];
  /** Fields read from the bill, kept for later checks */
  extracted?: Record<string, unknown> | null;
}

/** Records a kept file as a document of an item or a renewal. The id must match the kept file's name. */
export function addDocument(
  db: Db,
  d: NewDocument,
  id: string = newId(),
  now = new Date(),
): string {
  saveRow(db, 'documents', {
    id,
    vault_id: d.vaultId,
    item_id: d.itemId ?? null,
    renewal_id: d.renewalId ?? null,
    kind: d.kind ?? (d.renewalId ? 'policy' : 'invoice'),
    file_key: `v/${d.vaultId}/d/${id}.${extFor(d.mime)}`,
    mime_type: d.mime,
    bytes: d.bytes,
    pages: d.pages,
    sha256: d.sha,
    upload_state: 'pending',
    extracted: d.extracted ?? null,
    extracted_by: d.extracted ? 'device' : null,
    source: d.source,
  });
  db.insert(local_files)
    .values({
      document_id: id,
      local_path: d.localUri,
      upload_state: 'pending',
      updated_at: now.toISOString(),
    })
    .onConflictDoUpdate({ target: local_files.document_id, set: { local_path: d.localUri } })
    .run();
  dataChanged();
  return id;
}

/** What someone may call a file of an item, and of a renewal (DocumentKindSheet) */
export const documentKinds = {
  item: ['invoice', 'warranty_card', 'manual', 'photo', 'certificate', 'other'],
  renewal: ['policy', 'certificate', 'invoice', 'other'],
} as const satisfies Record<DocumentOwner['kind'], readonly DocumentRow['kind'][]>;

export function setDocumentKind(db: Db, id: string, kind: DocumentRow['kind']): void {
  saveRow(db, 'documents', { id, kind });
  dataChanged();
}

export interface ItemDocument extends DocumentRow {
  /** The file on this phone, or null when it was added on another phone and isn't downloaded */
  localUri: string | null;
  /** How backing it up went (features/backup) */
  localState: (typeof local_files.$inferSelect)['upload_state'] | null;
  attempts: number;
}

export type DocumentOwner = { kind: 'item' | 'renewal'; id: string; name: string };

export function documentsFor(db: Db, owner: Pick<DocumentOwner, 'kind' | 'id'>): ItemDocument[] {
  const of = owner.kind === 'item' ? documents.item_id : documents.renewal_id;
  return db
    .select({ doc: documents, file: local_files })
    .from(documents)
    .leftJoin(local_files, eq(local_files.document_id, documents.id))
    .where(and(eq(of, owner.id), isNull(documents.deleted_at)))
    .orderBy(asc(documents.created_at))
    .all()
    .map((r) => ({
      ...r.doc,
      // Found by name first: the saved address is lost on sign-out and goes stale on iOS updates
      localUri: keptFile(`${r.doc.id}.${extFor(r.doc.mime_type)}`) ?? r.file?.local_path ?? null,
      localState: r.file?.upload_state ?? null,
      attempts: r.file?.attempts ?? 0,
    }));
}
