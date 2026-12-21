// On a phone that has the key: a new phone of the same person asks for it ("Use my other phone
// instead"). Asked when the app comes to the front and every half minute while it is open. Yes only
// sends the key encrypted to that phone, after the person has compared the number on both.
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useSession } from '@/auth/session';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, toast, useUi } from '@/ui';
import { Smartphone } from '@/ui/icons';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { usePrivateKey } from './key';
import { approve, decline, type KeyRequest, openRequests, requestNumber } from './server';

const EVERY_MS = 30_000;

export function ApproveHost() {
  const { t } = useUi();
  const { palette } = useTheme();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const hasKey = usePrivateKey((s) => s.key !== null);
  const [request, setRequest] = useState<KeyRequest | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId || !hasKey) return;
    let live = true;
    const look = () =>
      void openRequests().then((list) => {
        if (live && list.length) setRequest((r) => r ?? list[0]!);
      });
    look();
    const id = setInterval(look, EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      live = false;
      clearInterval(id);
      sub.remove();
    };
  }, [userId, hasKey]);

  if (!request || !userId) return null;
  const number = requestNumber(request);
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
        void approve(userId, request).then((ok) => {
          setBusy(false);
          setRequest(null);
          toast({ message: ok ? t('private.approved') : t('private.offline') });
        });
      }}
      onClose={() => {
        void decline(request);
        setRequest(null);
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
