// Lives at the root of the app: the Add sheet, toasts, and files shared into Sambhal from other apps
// (FR-CAP-3). A share that arrives before sign-in waits until the user is signed in and set up.
import { router } from 'expo-router';
import { useIncomingShare } from 'expo-sharing';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { useSession } from '@/auth/session';
import { FreeLimitSheet } from '@/features/limits/FreeLimitSheet';
import { usePrefs } from '@/prefs/store';
import { ToastHost } from '@/ui';
import { AddSheet } from './AddSheet';
import { asBillMime, type PickedFile } from './native';

/** The file shared into the app, waiting on Save to Sambhal (null: nothing, 'unsupported': not a bill file) */
export const useIncomingFile = create<{
  file: PickedFile | 'unsupported' | null;
  clear: (() => void) | null;
}>(() => ({ file: null, clear: null }));

function ShareWatcher() {
  const { resolvedSharedPayloads, clearSharedPayloads } = useIncomingShare();
  const signedIn = useSession((s) => s.session !== null);
  const setupDone = usePrefs((s) => s.setupDone);

  useEffect(() => {
    if (!resolvedSharedPayloads.length || !signedIn || !setupDone) return;
    const p = resolvedSharedPayloads.find((x) => x.contentUri);
    const mime = p ? asBillMime(p.contentMimeType ?? p.mimeType, p.originalName ?? '') : null;
    useIncomingFile.setState({
      file:
        p?.contentUri && mime
          ? {
              uri: p.contentUri,
              mime,
              name: p.originalName ?? (mime === 'application/pdf' ? 'Bill.pdf' : 'Bill.jpg'),
            }
          : 'unsupported',
      clear: clearSharedPayloads,
    });
    router.push('/capture/share');
  }, [resolvedSharedPayloads, clearSharedPayloads, signedIn, setupDone]);
  return null;
}

export function CaptureHost() {
  return (
    <>
      {/* Sharing into the app exists only on phones */}
      {Platform.OS !== 'web' ? <ShareWatcher /> : null}
      <AddSheet />
      <FreeLimitSheet />
      <ToastHost />
    </>
  );
}
