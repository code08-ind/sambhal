// The add-a-bill flow (06_DESIGN_DOC.md section 6.4): scan or pick (or receive) a file, read it on
// the phone, check it isn't saved already, then save it with a new item or attach it to one.
import {
  type BillFields,
  countPdfPages,
  type Found,
  paperKind,
  readBillPages,
} from '@sambhal/shared';
import { create } from 'zustand';
import { dataChanged } from '@/data/changes';
import type { Db } from '@/db/types';
import { createItem, type ItemFields, saveCoverage } from '@/features/items/model';
import { newId } from '@/sync/ids';
import { saveRow } from '@/sync/local';
import {
  addDocument,
  type DocumentRow,
  type DocumentSource,
  extFor,
  findDocumentBySha,
} from './documents';
import * as native from './native';
import { pdfPictures, readPdfText } from './pdfText';

export interface Duplicate {
  documentId: string;
  savedAt: string;
  itemId: string | null;
  itemName: string | null;
  store: string | null;
  date: string | null;
  price: number | null;
}

export interface CaptureDraft {
  source: DocumentSource;
  /** Null for a forwarded message with no file: its text becomes the item's note */
  fileUri: string | null;
  mime: native.BillMime;
  name: string;
  pages: number;
  bytes: number;
  sha: string;
  /** An image to show on Check details (the first scanned page, or the photo) */
  previewUri: string | null;
  fields: BillFields;
  /** Text read from the bill on the phone (kept for Search), or null when not read */
  text: string | null;
  /** 'nothing': an image with no readable text (Upload error); 'skipped': a PDF without words, a picture of a bill */
  read: 'read' | 'nothing' | 'skipped';
  duplicate: Duplicate | null;
  /** Added by voice: what `fields` has no place for */
  said?: { name?: Found<string>; months?: number; room?: string; delivery?: string };
  /** Set when it came from Forwarded bills: marked there once saved or discarded */
  forwardedId?: string;
}

export const useCapture = create<{
  draft: CaptureDraft | null;
  set: (d: CaptureDraft | null) => void;
}>((set) => ({ draft: null, set: (draft) => set({ draft }) }));

/** The server's limit for one file (documents.bytes) */
export const MAX_BILL_BYTES = 20 * 1024 * 1024;
export class FileTooLargeError extends Error {}

async function finish(
  db: Db,
  vaultId: string,
  base: Pick<CaptureDraft, 'source' | 'mime' | 'name' | 'previewUri'> & { fileUri: string },
  /** Pictures of its pages. None: a PDF, whose own words are read if it has them. */
  pictures: readonly string[],
): Promise<CaptureDraft> {
  const { bytes, data } = native.fileInfo(base.fileUri);
  if (bytes > MAX_BILL_BYTES) throw new FileTooLargeError();
  const sha = await native.sha256(base.fileUri);
  const pages = base.mime === 'application/pdf' ? countPdfPages(data) : 1;
  const texts: string[] = [];
  if (pictures.length) for (const p of pictures) texts.push(await native.readImageText(p));
  else {
    const words = await readPdfText(data);
    if (words.trim()) texts.push(words);
    // A scan sent as a PDF: its pages are pictures
    else
      for (const [i, picture] of (await pdfPictures(data)).entries()) {
        const uri = native.writeCache(`page-${i}.jpg`, picture);
        texts.push(await native.readImageText(uri));
        native.dropFile(uri);
      }
  }
  const text = texts.join('\n').trim();
  const fields = readBillPages(texts);
  const hit = findDocumentBySha(db, vaultId, sha);
  return {
    ...base,
    sha,
    bytes,
    pages,
    fields,
    text: text || null,
    read: Object.keys(fields).length ? 'read' : pictures.length ? 'nothing' : 'skipped',
    duplicate: hit
      ? {
          documentId: hit.doc.id,
          savedAt: hit.doc.created_at,
          itemId: hit.item?.id ?? null,
          itemName: hit.item?.name ?? null,
          store: hit.item?.store_name ?? null,
          date: hit.item?.purchase_date ?? null,
          price: hit.item?.price_paise ?? null,
        }
      : null,
  };
}

/** Scan with the camera into one PDF, and read its pages. Null if the scan was cancelled. */
export async function captureScan(db: Db, vaultId: string): Promise<CaptureDraft | null> {
  const pages = await native.scanPages();
  if (!pages?.length) return null;
  const pdf = await native.pagesToPdf(pages);
  return finish(
    db,
    vaultId,
    {
      source: 'scan',
      fileUri: pdf,
      mime: 'application/pdf',
      name: 'Scan.pdf',
      previewUri: pages[0] ?? null,
    },
    pages,
  );
}

/** A picked or shared file. Read on the phone: photos, and PDFs that have words in them. */
export async function captureFile(
  db: Db,
  vaultId: string,
  file: native.PickedFile,
  source: 'upload' | 'share' | 'whatsapp' | 'email',
): Promise<CaptureDraft> {
  const image = file.mime !== 'application/pdf';
  return finish(
    db,
    vaultId,
    {
      source,
      fileUri: file.uri,
      mime: file.mime,
      name: file.name,
      previewUri: image ? file.uri : null,
    },
    image ? [file.uri] : [],
  );
}

/** A forwarded order message with no file. `fields` is what was read in it. */
export function captureText(
  text: string,
  fields: BillFields,
  source: 'whatsapp' | 'email',
): CaptureDraft {
  return {
    source,
    fileUri: null,
    mime: 'application/pdf', // unused: there is no file
    name: '',
    pages: 0,
    bytes: 0,
    sha: '',
    previewUri: null,
    fields,
    text,
    read: Object.keys(fields).length ? 'read' : 'skipped',
    duplicate: null,
  };
}

function keep(
  db: Db,
  draft: CaptureDraft & { fileUri: string },
  vaultId: string,
  owner: { itemId?: string; renewalId?: string; kind?: DocumentRow['kind'] },
  makeId: () => string,
) {
  const id = makeId();
  const localUri = native.keepFile(draft.fileUri, `${id}.${extFor(draft.mime)}`);
  const kind = owner.kind ?? (owner.itemId && draft.text ? paperKind(draft.text) : null);
  const extracted: Record<string, unknown> = Object.fromEntries(
    Object.entries(draft.fields).map(([k, v]) => [k, v.value]),
  );
  // The bill's words, for offline search (FR-ORG-1); capped so the row stays small
  if (draft.text) extracted.text = clip(draft.text, 4000);
  addDocument(
    db,
    {
      vaultId,
      ...owner,
      kind: kind ?? undefined,
      sha: draft.sha,
      mime: draft.mime,
      bytes: draft.bytes,
      pages: draft.pages,
      source: draft.source,
      localUri,
      extracted: Object.keys(extracted).length ? extracted : null,
    },
    id,
  );
  return id;
}

/** Whole characters only, and no NUL: the server refuses half an emoji and NUL in text */
const clip = (s: string, max: number) => [...s.replaceAll('\u0000', '')].slice(0, max).join('');

const hasFile = (d: CaptureDraft): d is CaptureDraft & { fileUri: string } => d.fileUri !== null;

/** Saves a new item from Check details, with its bill and, if chosen, its warranty */
export function saveNewItem(
  db: Db,
  draft: CaptureDraft,
  vaultId: string,
  fields: ItemFields,
  warranty: { starts_on: string; ends_on: string } | null,
  makeId: () => string = newId,
): string {
  const itemId = createItem(db, vaultId, fields, makeId, draft.source);
  if (warranty)
    saveCoverage(
      db,
      { id: itemId, vault_id: vaultId },
      { kind: 'warranty', ...warranty },
      undefined,
      makeId,
    );
  if (hasFile(draft)) keep(db, draft, vaultId, { itemId }, makeId);
  else if (draft.text) {
    saveRow(db, 'items', { id: itemId, notes: clip(draft.text, 2000) });
    dataChanged();
  }
  return itemId;
}

/** Adds the file to an item that already exists ("Add to existing item", an item's Documents) */
export function attachToItem(
  db: Db,
  draft: CaptureDraft,
  vaultId: string,
  itemId: string,
  makeId: () => string = newId,
  kind?: DocumentRow['kind'],
): string {
  if (!hasFile(draft)) throw new Error('Nothing to attach');
  return keep(db, draft, vaultId, { itemId, kind }, makeId);
}

/** Adds the file to a renewal (a policy PDF or certificate; FR-REN-4) */
export function attachToRenewal(
  db: Db,
  draft: CaptureDraft,
  vaultId: string,
  renewalId: string,
  makeId: () => string = newId,
): string {
  if (!hasFile(draft)) throw new Error('Nothing to attach');
  return keep(db, draft, vaultId, { renewalId }, makeId);
}
