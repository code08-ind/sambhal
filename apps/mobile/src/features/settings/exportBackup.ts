// The full backup (Designs/Export data, "ZIP"): the spreadsheet and every bill and photo, in a folder
// for each thing. Files that are only in the online backup are fetched first.
import { isNull } from 'drizzle-orm';
import type { TFunction } from 'i18next';
import { items } from '@/db/schema';
import type { Db } from '@/db/types';
import { listFiles } from '@/features/backup/model';
import { extFor } from '@/features/capture/documents';
import { safeName } from '@/lib/zip';
import type { ExportOptions } from './exportData';

export interface BackupFile {
  id: string;
  /** In the ZIP: "LG Washing Machine/Invoice.pdf" */
  path: string;
  /** Null: not on this phone */
  uri: string | null;
}

export function backupFiles(db: Db, o: ExportOptions, t: TFunction): BackupFile[] {
  const archived = new Set(
    o.includeArchived
      ? []
      : db
          .select({ id: items.id, at: items.archived_at })
          .from(items)
          .where(isNull(items.deleted_at))
          .all()
          .filter((i) => i.at)
          .map((i) => i.id),
  );
  // Two things may share a name, and one may have two invoices
  const taken = new Set<string>();
  const folders = new Map<string, string>();
  const free = (path: string, end = '') => {
    let n = 1;
    let out = path + end;
    while (taken.has(out.toLowerCase())) out = `${path} ${++n}${end}`;
    taken.add(out.toLowerCase());
    return out;
  };
  return listFiles(db)
    .filter(
      ({ doc }) =>
        doc.vault_id !== o.withoutVault &&
        // Extra private and this phone has no key: it can't be opened
        !doc.locked &&
        !(doc.item_id && archived.has(doc.item_id)),
    )
    .reverse() // oldest first, so a second invoice is "Invoice 2"
    .map(({ doc, owner, localUri }) => {
      const thing = doc.item_id ?? doc.renewal_id ?? '';
      const folder = folders.get(thing) ?? free(safeName(owner ?? '-'));
      folders.set(thing, folder);
      return {
        id: doc.id,
        path: free(
          `${folder}/${safeName(t(`docs.kind.${doc.kind}`))}`,
          `.${extFor(doc.mime_type)}`,
        ),
        uri: localUri,
      };
    });
}
