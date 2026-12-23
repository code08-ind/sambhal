// A thing that is locked on this phone (it has no key yet), and what belongs to it. LockGate stands in
// front of every screen that shows or changes one: a change could only overwrite words this phone
// can't see (sync/local.ts refuses it), so the screen leads to "Open your private things" instead.
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { type ReactNode, useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { claims, items, renewals } from '@/db/schema';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, useUi } from '@/ui';
import { ArrowLeft, Lock } from '@/ui/icons';

/** Stitch "Item Detail - Extra private", on a phone without the key */
export function LockedScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-3 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1 text-center">
            {t('private.lockedName')}
          </Text>
          <View className="w-12" />
        </View>
        <View className="h-36 items-center justify-center rounded-xl bg-surface">
          <Lock size={56} color={palette.brand700} strokeWidth={1.25} />
        </View>
        <Card className="gap-3">
          <Text variant="title">{t('private.lockedTitle')}</Text>
          <Text variant="body" tone="ink-600">
            {t('private.lockedBody')}
          </Text>
          <Button label={t('private.open')} onPress={() => router.push('/private/open')} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

export function LockGate({
  kind,
  id,
  children,
}: {
  kind: 'item' | 'renewal' | 'claim';
  id: string;
  children: ReactNode;
}) {
  const version = useDataVersion((s) => s.version);
  const locked = useMemo(() => {
    const table = kind === 'item' ? items : kind === 'renewal' ? renewals : claims;
    return db.select({ l: table.locked }).from(table).where(eq(table.id, id)).get()?.l === 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  }, [kind, id, version]);
  return locked ? <LockedScreen /> : children;
}
