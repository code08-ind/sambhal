// Forwarded bills (Designs/Email drafts, renamed; FR-CAP-6, FR-CAP-10): what the user sent to Sambhal, each
// with Discard and Review. Review fetches the file and opens Check details; nothing is an item
// until it is saved there.
import { goBack } from '@/lib/nav';
import { formatDate, formatMoney, formatTime } from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { db } from '@/db/client';
import { currentVault } from '@/features/capture/actions';
import { useCapture } from '@/features/capture/draft';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, EmptyState, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft, Mail, MessageCircle, Paperclip, Sparkles } from '@/ui/icons';
import {
  type ForwardedBill,
  loadForwardingStatus,
  markForwarded,
  messageFields,
  openForwarded,
  syncForwarded,
  useForwarding,
} from './model';

const pad = (n: number) => String(n).padStart(2, '0');

/** A long file name keeps its start and its end, on one line */
const shortFile = (name: string) =>
  name.length > 30 ? `${name.slice(0, 16)}…${name.slice(-12)}` : name;

function BillCard({
  bill,
  busy,
  disabled,
  onReview,
}: {
  bill: ForwardedBill;
  busy: boolean;
  disabled: boolean;
  onReview: () => void;
}) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const today = useToday();
  const at = new Date(bill.received_at);
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = formatTime(`${pad(at.getHours())}:${pad(at.getMinutes())}`, language);
  const said = messageFields(bill);
  const found = [
    said.store?.value ?? said.brand?.value,
    said.total ? formatMoney(said.total.value) : null,
  ]
    .filter(Boolean)
    .join('\u00a0· ');
  // The Hindi heading font pulls an ordinary space after a dot shut
  const title = (bill.title ?? t('forwarding.photo')).replaceAll('· ', '·\u00a0');
  const Channel = bill.channel === 'email' ? Mail : MessageCircle;
  return (
    <Card className="gap-4">
      <View className="gap-1">
        <Text variant="title" numberOfLines={3}>
          {title}
        </Text>
        <View className="flex-row items-center gap-2">
          <Channel size={16} color={palette.ink600} />
          <Text variant="body" tone="ink-600" tabular className="flex-1">
            {`${t(`forwarding.${bill.channel}`)} · ${day === today ? time : formatDate(day, language)}`}
          </Text>
        </View>
      </View>
      {bill.file_name && bill.file_name !== bill.title ? (
        <View className="max-w-full flex-row items-center gap-2 self-start rounded-pill bg-surface-2 px-3 py-2">
          <View className="shrink-0">
            <Paperclip size={16} color={palette.ink600} />
          </View>
          <Text variant="label" numberOfLines={1} className="min-w-0 shrink">
            {shortFile(bill.file_name)}
          </Text>
        </View>
      ) : null}
      {found ? (
        <View className="flex-row items-center gap-3 rounded-md bg-covered-50 px-4 py-3">
          <Sparkles size={18} color={palette.covered600} />
          <Text variant="body" tone="covered-600" className="flex-1">
            {found}
          </Text>
        </View>
      ) : null}
      <View className="flex-row justify-end gap-2">
        <Button
          label={t('forwarding.discard')}
          variant="quiet"
          size="M"
          disabled={disabled}
          accessibilityHint={title}
          onPress={() => {
            markForwarded(bill.id, 'discarded');
            toast({ message: t('forwarding.discarded') });
          }}
        />
        <Button
          label={t('forwarding.review')}
          size="M"
          loading={busy}
          disabled={disabled}
          accessibilityHint={title}
          onPress={onReview}
        />
      </View>
    </Card>
  );
}

export function ForwardedScreen() {
  const { t } = useUi();
  const { status, bills } = useForwarding();
  const [offline, setOffline] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void syncForwarded()
      .catch(() => false)
      .then((ok) => setOffline(!ok));
    void loadForwardingStatus().catch(() => false);
  }, []);

  async function review(bill: ForwardedBill) {
    const vault = currentVault();
    if (!vault) return setError(t('capture.notReady'));
    setOpening(bill.id);
    setError(null);
    const draft = await openForwarded(db, vault, bill).catch(() => 'offline' as const);
    setOpening(null);
    if (draft === 'gone')
      return setError(t(bill.channel === 'email' ? 'forwarding.goneEmail' : 'forwarding.gone'));
    if (draft === 'offline') return setError(t('forwarding.openFailed'));
    useCapture.getState().set(draft);
    router.push('/capture/review');
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('forwarding.listTitle')}
          </Text>
        </View>
        {status?.email?.address && bills.length ? (
          <Text variant="body" tone="ink-600">
            {t('forwarding.sentTo', { address: status.email.address })}
          </Text>
        ) : null}
        {offline ? (
          <Text variant="body" tone="ink-600">
            {t('forwarding.offline')}
          </Text>
        ) : null}
        {error ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {bills.length ? (
          bills.map((b) => (
            <BillCard
              key={b.id}
              bill={b}
              busy={opening === b.id}
              disabled={opening !== null}
              onReview={() => void review(b)}
            />
          ))
        ) : (
          <EmptyState title={t('forwarding.empty')} />
        )}
        {status && status.limit !== null ? (
          <View className="rounded-lg border border-line bg-surface-2 p-4">
            <Text variant="body" tone="ink-600" tabular>
              {t('forwarding.used', { used: status.used, limit: status.limit })}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
