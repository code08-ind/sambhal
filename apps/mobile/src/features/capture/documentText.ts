import type { TFunction } from 'i18next';
import { toast } from '@/ui';
import type { ItemDocument } from './documents';
import { fileExists, openFile } from './native';

/** "Invoice · PDF · 2 pages" */
export function documentLabel(d: ItemDocument, t: TFunction): string {
  const pdf = d.mime_type === 'application/pdf';
  return `${t(`docs.kind.${d.kind}`)} · ${pdf ? 'PDF' : d.mime_type.split('/')[1]?.toUpperCase()}${pdf ? ` · ${t('review.pages', { count: d.pages })}` : ''}`;
}

/** Opens it in the phone's viewer, or says it is on another phone */
export function openDocument(d: ItemDocument, t: TFunction): void {
  if (d.localUri && fileExists(d.localUri)) void openFile(d.localUri);
  else toast({ message: t('docs.elsewhere') });
}
