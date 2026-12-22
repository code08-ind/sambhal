// On a phone that has the key: a new phone of the same person asks for it ("Use my other phone
// instead"). Looked for when the app comes to the front and every half minute while it is open. First
// the person is asked whether they are setting up a phone right now: only a yes makes this phone's one
// offer (server.ts), and nothing happens before it. Then it looks every two seconds until the new phone
// reveals its key and there is a number to compare. Yes to that sends the key, encrypted to that phone.
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useSession } from '@/auth/session';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, toast, useUi } from '@/ui';
import { Smartphone } from '@/ui/icons';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { usePrivateKey } from './key';
import type { Exchange } from './crypto';
import { approve, checkOffer, decline, type KeyRequest, offerTo, openRequests } from './server';

const EVERY_MS = 30_000;
/** While a new phone this one has answered is about to reveal its key */
const SOON_MS = 2_000;
/** Asked about already, whatever the answer was */
const asked = new Set<string>();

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
  /** A new phone the person hasn't been asked about yet */
  const [asking, setAsking] = useState<KeyRequest | null>(null);
  /** The request this phone made its offer to */
  const [offered, setOffered] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId || !hasKey || shown || asking) return;
    let on = true;
    const look = async () => {
      const requests = await openRequests();
      if (!on || !requests) return;
      if (!offered) {
        const next = requests.find((r) => !r.offer_public && !asked.has(r.id));
        if (next) setAsking(next);
        return;
      }
      const r = requests.find((x) => x.id === offered);
      const step = r ? await checkOffer(r) : ({ is: 'gone' } as const);
      if (!on || step.is === 'waiting') return;
      setOffered(null);
      if (step.is === 'compare' && r)
        setShown({ request: r, number: step.number, exchange: step.exchange });
      else toast({ message: t('private.approveDropped'), problem: true });
    };
    void look();
    const id = setInterval(() => void look(), offered ? SOON_MS : EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void look());
    return () => {
      on = false;
      clearInterval(id);
      sub.remove();
    };
  }, [userId, hasKey, shown, asking, offered, t]);

  if (asking && userId) {
    const answer = (yes: boolean) => {
      asked.add(asking.id);
      if (!yes) {
        void decline(asking);
        setAsking(null);
        toast({ message: t('private.turnedDown') });
        return;
      }
      setBusy(true);
      void offerTo(asking).then((made) => {
        setBusy(false);
        setAsking(null);
        if (made === 'offered') setOffered(asking.id);
        if (made === 'too_many') void decline(asking);
        toast({
          message: t(
            made === 'offered'
              ? 'private.approveNext'
              : made === 'too_many'
                ? 'private.approveTooMany'
                : 'private.approveDropped',
          ),
        });
      });
    };
    return (
      <ConfirmDialog
        icon={Smartphone}
        calm
        title={t('private.approveAskTitle')}
        body={t('private.approveAskBody')}
        action={t('private.approveAskYes')}
        cancel={t('private.approveNo')}
        busy={busy}
        onConfirm={() => answer(true)}
        onClose={() => answer(false)}
      />
    );
  }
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
          toast({ message: ok ? t('private.approved') : t('private.offline'), problem: !ok });
        });
      }}
      onClose={() => {
        void decline(request);
        setShown(null);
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
