import type { TFunction } from 'i18next';
import { db } from '@/db/client';
import { bringHere } from '@/features/backup/engine';
import { useBackup } from '@/features/backup/store';
import { toast } from '@/ui';
import { extFor, type ItemDocument } from './documents';
import { fileExists, keptFile, openFile } from './native';
import { local_files } from '@/db/schema';
import { eq } from 'drizzle-orm';

/** "Invoice · PDF · 2 pages" */
export function documentLabel(d: ItemDocument, t: TFunction): string {
  const pdf = d.mime_type === 'application/pdf';
  return `${t(`docs.kind.${d.kind}`)} · ${pdf ? 'PDF' : d.mime_type.split('/')[1]?.toUpperCase()}${pdf ? ` · ${t('review.pages', { count: d.pages })}` : ''}`;
}

/** Opens it in the phone's viewer, fetching it from the backup first if needed */
export function openDocument(d: ItemDocument, t: TFunction): void {
  if (d.localUri && fileExists(d.localUri)) void openFile(d.localUri);
  else if (!useBackup.getState().status?.available) toast({ message: t('docs.elsewhere') });
  else if (d.upload_state !== 'uploaded')
    toast({ message: t('docs.notYetBackedUp'), problem: true });
  else
    void bringHere([d.id]).then((came) => {
      const uri =
        keptFile(`${d.id}.${extFor(d.mime_type)}`) ??
        db.select().from(local_files).where(eq(local_files.document_id, d.id)).get()?.local_path;
      if (came && uri) void openFile(uri);
      else toast({ message: t('docs.notFetched'), problem: true });
    });
}
