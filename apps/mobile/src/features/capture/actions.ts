// What happens after a scan or pick: open Check details for a new item, or attach the file to an
// item straight away (from the item's Documents), with the same-file check either way.
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { create } from 'zustand';
import { useSession } from '@/auth/session';
import { db } from '@/db/client';
import { personalVaultId } from '@/features/items/model';
import { toast } from '@/ui';
import { attachToItem, type CaptureDraft, captureFile, captureScan, useCapture } from './draft';
import { pickBillFile } from './native';

/** The Add sheet: open or not, and whether it adds to an item that exists */
export const useAddSheet = create<{
  open: boolean;
  attachTo: { id: string; name: string } | null;
  busy: boolean;
  error: string | null;
  show: (attachTo?: { id: string; name: string }) => void;
  close: () => void;
}>((set) => ({
  open: false,
  attachTo: null,
  busy: false,
  error: null,
  show: (attachTo) => set({ open: true, attachTo: attachTo ?? null, error: null, busy: false }),
  close: () => set({ open: false, busy: false, error: null }),
}));

export const currentVault = () => {
  const userId = useSession.getState().session?.user.id;
  return userId ? personalVaultId(db, userId) : null;
};

/** Shows a captured file: duplicates and new items go to Check details; attachments save at once */
export function openDraft(
  draft: CaptureDraft,
  attachTo: { id: string; name: string } | null,
  t: TFunction,
) {
  const vault = currentVault();
  if (attachTo && vault && !draft.duplicate) {
    attachToItem(db, draft, vault, attachTo.id);
    toast({ message: t('toast.added', { name: attachTo.name }) });
    return;
  }
  useCapture.getState().set(draft);
  router.push('/capture/review');
}

export async function runCapture(kind: 'scan' | 'upload', t: TFunction): Promise<void> {
  const sheet = useAddSheet.getState();
  const vault = currentVault();
  if (!vault) {
    useAddSheet.setState({ error: t('capture.notReady') });
    return;
  }
  useAddSheet.setState({ busy: true, error: null });
  try {
    let draft: CaptureDraft | null;
    if (kind === 'scan') draft = await captureScan(db, vault);
    else {
      const file = await pickBillFile().catch(() => {
        throw new Error('file');
      });
      draft = file ? await captureFile(db, vault, file, 'upload') : null;
    }
    if (!draft) {
      useAddSheet.setState({ busy: false }); // cancelled
      return;
    }
    const attachTo = sheet.attachTo;
    useAddSheet.getState().close();
    openDraft(draft, attachTo, t);
  } catch (e) {
    useAddSheet.setState({
      busy: false,
      error:
        kind === 'scan' && !(e instanceof Error && e.message === 'file')
          ? t('capture.scanFailed')
          : t('capture.fileFailed'),
    });
  }
}
