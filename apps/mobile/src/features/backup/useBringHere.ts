import { useEffect } from 'react';
import { db } from '@/db/client';
import { documentsFor } from '@/features/capture/documents';
import { bringHere } from './engine';

/** Fetches a thing's bills that are only on the backup, for a screen about to send them somewhere */
export function useBringHere(itemId: string): void {
  useEffect(() => {
    const missing = documentsFor(db, { kind: 'item', id: itemId })
      .filter((d) => !d.localUri && d.upload_state === 'uploaded')
      .map((d) => d.id);
    if (missing.length) void bringHere(missing);
  }, [itemId]);
}
