// Bills on the dashboard (FR-WEB-3, FR-WEB-4): opened from and sent to the storage with signed
// addresses, as the phone does (03_API_DESIGN.md section 5). Off until the build knows the storage
// (NEXT_PUBLIC_FILES_URL) and the server says it is there.
import { countPdfPages } from '@sambhal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { site } from '@/site';
import type { text } from '@/text';

export type FileProblem = keyof (typeof text)['en']['dash']['fileErrors'];

const KINDS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
export const ACCEPT = Object.keys(KINDS).join(',');
const MAX_BYTES = 20 * 1024 * 1024;

/** Before anything is sent */
export const fileProblem = (f: Pick<File, 'type' | 'size'>): FileProblem | null =>
  !KINDS[f.type] || !f.size ? 'kind' : f.size > MAX_BYTES ? 'size' : null;

async function ask<T>(db: SupabaseClient, path: string, body?: object): Promise<T | null> {
  const { data, error } = await db.functions.invoke(path, body ? { body } : { method: 'GET' });
  return error ? null : (data as T);
}

export async function filesOn(db: SupabaseClient): Promise<boolean> {
  if (!site.filesUrl) return false;
  return (await ask<{ available: boolean }>(db, 'files-upload-url'))?.available === true;
}

/** Saves the file as a bill of the item. Null when it is in the storage. */
export async function sendBill(
  db: SupabaseClient,
  item: { id: string; vault_id: string },
  file: File,
): Promise<FileProblem | null> {
  const wrong = fileProblem(file);
  if (wrong) return wrong;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    const id = crypto.randomUUID();
    const row = {
      id,
      vault_id: item.vault_id,
      item_id: item.id,
      kind: 'invoice',
      file_key: `v/${item.vault_id}/d/${id}.${KINDS[file.type]}`,
      mime_type: file.type,
      bytes: data.length,
      pages: file.type === 'application/pdf' ? countPdfPages(data) : 1,
      sha256: [...hash].map((b) => b.toString(16).padStart(2, '0')).join(''),
      source: 'web',
    };
    const change = (op: 'upsert' | 'delete') =>
      db.rpc('sync_push', {
        changes: [{ table: 'documents', op, base_seq: 0, row: op === 'upsert' ? row : { id } }],
      });
    const saved = await change('upsert');
    if (saved.error) return 'failed';
    const code = (saved.data as { rejected: { code: string }[] }).rejected[0]?.code;
    if (code) return code === 'duplicate' || code === 'forbidden' ? code : 'failed';

    const problem = await upload(db, id, file);
    // A bill nobody has the file of would be a dead end on every phone
    if (problem) await change('delete');
    return problem;
  } catch {
    return 'failed'; // offline
  }
}

async function upload(db: SupabaseClient, id: string, file: File): Promise<FileProblem | null> {
  try {
    const place = await ask<{
      outcome: string;
      upload_url: string;
      headers: Record<string, string>;
    }>(db, 'files-upload-url', { document_id: id });
    if (place?.outcome === 'storage_full') return 'full';
    if (place?.outcome !== 'ok') return 'failed';
    const put = await fetch(place.upload_url, {
      method: 'PUT',
      headers: place.headers,
      body: file,
    });
    if (!put.ok) return 'failed';
    const done = await ask<{ uploaded: boolean }>(db, 'files-complete', { document_id: id });
    return done?.uploaded ? null : 'failed';
  } catch {
    return 'failed';
  }
}

export async function fileUrls(
  db: SupabaseClient,
  ids: readonly string[],
): Promise<Record<string, string>> {
  const got = await ask<{ files: { document_id: string; url: string }[] }>(
    db,
    'files-download-url',
    { document_ids: ids.slice(0, 50) },
  );
  return Object.fromEntries((got?.files ?? []).map((f) => [f.document_id, f.url]));
}

/** Addresses of these files, for pictures on the page. They work for ten minutes: long enough to load. */
export function useFileUrls(
  db: SupabaseClient | null,
  ids: readonly string[],
): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = ids.join(',');
  useEffect(() => {
    if (!db || !key) return;
    let here = true;
    void fileUrls(db, key.split(',')).then(
      (u) => here && setUrls(u),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [db, key]);
  return urls;
}
