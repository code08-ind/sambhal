// What happens after a scan or pick: open Check details for a new item, or attach the file to an
// item straight away (from the item's Documents), with the same-file check either way.
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { create } from 'zustand';
import { useSession } from '@/auth/session';
import { db } from '@/db/client';
import { personalVaultId } from '@/features/items/model';
import { toast } from '@/ui';
import { type DocumentOwner, vaultOfOwner } from './documents';
import {
  attachToItem,
  attachToRenewal,
  type CaptureDraft,
  captureFile,
  captureScan,
  FileTooLargeError,
  useCapture,
} from './draft';
import { pickBillFile } from './native';

/** The Add sheet: open or not, and whether it adds to an item that exists */
export const useAddSheet = create<{
  open: boolean;
  attachTo: DocumentOwner | null;
  /** Gets the captured file instead of it being saved at once (a form that isn't saved yet) */
  onDraft: ((draft: CaptureDraft) => void) | null;
  busy: boolean;
  error: string | null;
  show: (attachTo?: DocumentOwner, onDraft?: (draft: CaptureDraft) => void) => void;
  close: () => void;
}>((set) => ({
  open: false,
  attachTo: null,
  onDraft: null,
  busy: false,
  error: null,
  show: (attachTo, onDraft) =>
    set({
      open: true,
      attachTo: attachTo ?? null,
      onDraft: onDraft ?? null,
      error: null,
      busy: false,
    }),
  close: () => set({ open: false, busy: false, error: null }),
}));

export const currentVault = () => {
  const userId = useSession.getState().session?.user.id;
  return userId ? personalVaultId(db, userId) : null;
};

/** Shows a captured file: duplicates and new items go to Check details; attachments save at once */
export function openDraft(draft: CaptureDraft, attachTo: DocumentOwner | null, t: TFunction) {
  const vault = attachTo ? vaultOfOwner(db, attachTo) : null;
  if (attachTo && vault && !draft.duplicate) {
    if (attachTo.kind === 'renewal') attachToRenewal(db, draft, vault, attachTo.id);
    else attachToItem(db, draft, vault, attachTo.id);
    toast({ message: t('toast.added', { name: attachTo.name }) });
    return;
  }
  if (attachTo?.kind === 'renewal' || (attachTo && draft.duplicate?.itemId === attachTo.id)) {
    // Check details makes items; for a renewal, just say the file is already kept
    toast({ message: t('capture.alreadyKept') });
    return;
  }
  useCapture.getState().set(draft);
  router.push('/capture/review');
}

export async function runCapture(kind: 'scan' | 'upload', t: TFunction): Promise<void> {
  const sheet = useAddSheet.getState();
  const vault = sheet.attachTo ? vaultOfOwner(db, sheet.attachTo) : currentVault();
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
    useAddSheet.getState().close();
    if (sheet.onDraft) sheet.onDraft(draft);
    else openDraft(draft, sheet.attachTo, t);
  } catch (e) {
    useAddSheet.setState({
      busy: false,
      error:
        e instanceof FileTooLargeError
          ? t('capture.tooLarge')
          : kind === 'scan' && !(e instanceof Error && e.message === 'file')
            ? t('capture.scanFailed')
            : t('capture.fileFailed'),
    });
  }
}
