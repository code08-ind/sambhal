// On a phone that has the key: a new phone of the same person asks for it ("Use my other phone
// instead"). Asked when the app comes to the front and every half minute while it is open (every two
// seconds once it has answered a request, until the new phone reveals its key). Yes only sends the key
// encrypted to that phone, after the person has compared the number on both (crypto.ts).
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useSession } from '@/auth/session';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, toast, useUi } from '@/ui';
import { Smartphone } from '@/ui/icons';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { usePrivateKey } from './key';
import type { Exchange } from './crypto';
import { approve, decline, type KeyRequest, openRequests, takeRequest } from './server';

const EVERY_MS = 30_000;
/** While a new phone this one has answered is about to reveal its key */
const SOON_MS = 2_000;

export function ApproveHost() {
  const { t } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const hasKey = usePrivateKey((s) => s.key !== null);
  const [shown, setShown] = useState<{
    request: KeyRequest;
    number: string;
    exchange: Exchange;
  } | null>(null);
  const [soon, setSoon] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId || !hasKey || shown) return;
    let live = true;
    const look = async () => {
      let waiting = false;
      for (const r of await openRequests()) {
        const step = await takeRequest(r);
        if (!live) return;
        if (step.is === 'compare') {
          setShown({ request: r, number: step.number, exchange: step.exchange });
          return;
        }
        if (step.is === 'waiting') waiting = true;
      }
      if (live) setSoon(waiting);
    };
    void look();
    const id = setInterval(() => void look(), soon ? SOON_MS : EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void look());
    return () => {
      live = false;
      clearInterval(id);
      sub.remove();
    };
  }, [userId, hasKey, shown, soon]);

  if (!shown || !userId) return null;
  const { request, number, exchange } = shown;
  return (
    <ConfirmDialog
      icon={Smartphone}
      calm
      title={t('private.approveTitle')}
      body={t('private.approveBody')}
      action={t('private.approveYes')}
      cancel={t('private.approveNo')}
      busy={busy}
      onConfirm={() => {
        setBusy(true);
        void approve(userId, request, exchange).then((ok) => {
          setBusy(false);
          setShown(null);
          setSoon(false);
          toast({ message: ok ? t('private.approved') : t('private.offline') });
        });
      }}
      onClose={() => {
        void decline(request);
        setShown(null);
        setSoon(false);
        toast({ message: t('private.turnedDown') });
      }}
    >
      <View className="items-center py-2">
        <Text
          variant="display"
          tabular
          accessibilityLabel={number.replace(/ /g, '').split('').join(' ')}
          style={{ color: palette.ink900 }}
        >
          {number}
        </Text>
      </View>
    </ConfirmDialog>
  );
}
