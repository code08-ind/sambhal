// Extra private - What it means (Stitch Batch 8): what it gives and takes, then Set up. Once the account
// has its key on this phone, the same screen makes the thing private straight away.
import { PaidOnly } from '@/features/plans/PaidOnly';
import { useLeft } from '@/features/plans/tries';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { goBack } from '@/lib/nav';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft, Lock, Minus, TriangleAlert } from '@/ui/icons';
import { usePrivateKey } from './key';
import { makePrivate } from './model';
import { newDraft, serverKey } from './server';
import { useSetUp } from './setUpStore';

export function IntroScreen({ itemId }: { itemId: string }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const name = useMemo(
    () => db.select({ n: items.name }).from(items).where(eq(items.id, itemId)).get()?.n ?? '',
    [itemId],
  );
  const hasKey = usePrivateKey((s) => s.key !== null);
  const [busy, setBusy] = useState(false);
  const over = useLeft('privateItems') === 0;
  const [problem, setProblem] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setProblem(null);
    try {
      if (hasKey) {
        const done = await makePrivate(db, itemId);
        if (done === 'files_missing') return setProblem(t('private.filesMissing'));
        if (done !== 'done') return setProblem(t('private.offline'));
        void syncNow();
        toast({ message: t('private.madePrivate', { name }) });
        goBack();
        return;
      }
      const copy = await serverKey();
      if (copy === 'offline') return setProblem(t('private.offline'));
      if (copy) {
        // Set up on another phone: this one needs that key first
        router.push({ pathname: '/private/open', params: { then: itemId } });
        return;
      }
      useSetUp.setState({ draft: newDraft(), itemId });
      router.push({ pathname: '/items/[id]/private-code', params: { id: itemId } });
    } finally {
      setBusy(false);
    }
  }

  const giveUp = ['giveUp1', 'giveUp2', 'giveUp3', 'giveUp4'] as const;
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <View className="flex-1">
            <Text accessibilityRole="header" variant="headline">
              {t('private.title')}
            </Text>
            <Text variant="body" tone="ink-600" numberOfLines={1}>
              {name}
            </Text>
          </View>
        </View>

        <View className="items-center gap-3 py-4">
          <View className="h-20 w-20 items-center justify-center rounded-pill bg-brand-50">
            <Lock size={36} color={palette.brand700} strokeWidth={1.75} />
          </View>
          <Text variant="title" className="text-center">
            {t('private.heroTitle')}
          </Text>
          <Text variant="body" tone="ink-600" className="text-center">
            {t('private.heroBody')}
          </Text>
        </View>

        <Card className="gap-3">
          <Text accessibilityRole="header" variant="title">
            {t('private.giveUp')}
          </Text>
          {giveUp.map((k) => (
            <View key={k} className="flex-row items-center gap-3">
              <Minus size={18} color={palette.ink600} />
              <Text variant="body" className="flex-1">
                {t(`private.${k}`)}
              </Text>
            </View>
          ))}
          <Text variant="caption" tone="ink-600">
            {t('private.keepsDates')}
          </Text>
        </Card>

        <View className="flex-row items-start gap-3 rounded-lg bg-expired-50 p-4">
          <TriangleAlert size={22} color={palette.expired700} />
          <Text variant="body" tone="expired-700" className="flex-1">
            {t('private.loseWarning')}
          </Text>
        </View>

        {problem ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        {over ? (
          <PaidOnly title={t('tries.privateOver')} body={t('tries.privateBody')} />
        ) : (
          <Button
            label={hasKey ? t('private.makeIt') : t('private.setUp')}
            block
            loading={busy}
            onPress={() => void go()}
          />
        )}
        <Button label={t('private.notNow')} variant="ghost" block onPress={() => goBack()} />
      </ScrollView>
    </SafeAreaView>
  );
}
