// Your plan (Designs/Manage plan). Everybody is on Free until the Play Store payment is there
// (prices.ts); "Manage in Play Store" and "Restore purchases" come with it.
import { FREE_ITEM_LIMIT } from '@sambhal/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { formatBytes } from '@/features/backup/model';
import { useBackup } from '@/features/backup/store';
import { canForward, loadForwardingStatus, useForwarding } from '@/features/forwarding/model';
import { goBack } from '@/lib/nav';
import { liveItemCount } from '@/sync/requeue';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, GradientCard, IconButton, Stagger, Text, useUi } from '@/ui';
import { ArrowLeft, Star } from '@/ui/icons';

function Meter({ label, value, part }: { label: string; value: string; part: number }) {
  const { name } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} className="gap-2">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Text variant="headline">{label}</Text>
        <Text variant="body" tone="ink-600" tabular>
          {value}
        </Text>
      </View>
      <View
        className={`h-2 overflow-hidden rounded-pill bg-surface-2 ${name === 'highContrast' ? 'border border-ink-900' : ''}`}
      >
        <View
          className="h-2 rounded-pill bg-brand-600"
          style={{ width: `${Math.min(100, Math.round(part * 100))}%` }}
        />
      </View>
    </View>
  );
}

export function YourPlanScreen() {
  const { t } = useUi();
  useDataVersion((s) => s.version);
  const storage = useBackup((s) => s.status);
  const forwarding = useForwarding((s) => s.status);
  useEffect(() => void loadForwardingStatus().catch(() => false), []);
  const used = Math.min(liveItemCount(db), FREE_ITEM_LIMIT);
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('plans.yours')}
          </Text>
        </View>
        <Stagger>
          <GradientCard className="gap-2">
            <View className="flex-row items-center gap-1.5 self-start rounded-pill bg-white/20 px-2.5 py-1">
              <Star size={14} color="#FFFFFF" fill="#FFFFFF" />
              <Text variant="label" weight="600" tone="on-brand">
                {t('plans.active')}
              </Text>
            </View>
            <Text variant="display" tone="on-brand">
              {t('plans.freePrice')}
            </Text>
            <Text variant="body" tone="on-brand">
              {t('plans.freeForever')}
            </Text>
          </GradientCard>
          <Card className="gap-4">
            <Meter
              label={t('plans.items')}
              value={t('plans.ofItems', { used, limit: FREE_ITEM_LIMIT })}
              part={used / FREE_ITEM_LIMIT}
            />
            {storage?.available && storage.limit ? (
              <Meter
                label={t('plans.storage')}
                value={t('plans.ofStorage', {
                  used: formatBytes(storage.used ?? 0),
                  limit: formatBytes(storage.limit),
                })}
                part={(storage.used ?? 0) / storage.limit}
              />
            ) : null}
            {canForward(forwarding) && forwarding?.limit ? (
              <Meter
                label={t('plans.forwarded')}
                value={t('plans.ofItems', { used: forwarding.used, limit: forwarding.limit })}
                part={forwarding.used / forwarding.limit}
              />
            ) : null}
          </Card>
          <Button label={t('plans.see')} block onPress={() => router.push('/plans')} />
          <Text variant="label" tone="ink-600" className="text-center">
            {t('plans.keeps')}
          </Text>
        </Stagger>
      </ScrollView>
    </SafeAreaView>
  );
}
