// "3 of 10 items backed up" (free plan): how much of the backup is used, before it runs out
import { FREE_ITEM_LIMIT } from '@sambhal/shared';
import { useMemo } from 'react';
import { View } from 'react-native';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { paid, usePlan } from '@/features/plans/model';
import { liveItemCount } from '@/sync/requeue';
import { Card, Text, useUi } from '@/ui';

export function LimitMeter() {
  const { t } = useUi();
  const onPlan = usePlan((s) => paid(s.status));
  const version = useDataVersion((s) => s.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const count = useMemo(() => liveItemCount(db), [version]);
  if (!count || onPlan) return null;
  const used = Math.min(count, FREE_ITEM_LIMIT);
  const over = count - used;
  const near = FREE_ITEM_LIMIT - used <= 2;
  const line = over
    ? t('freeLimit.over', { count: over })
    : near && used < FREE_ITEM_LIMIT
      ? t('freeLimit.left', { count: FREE_ITEM_LIMIT - used })
      : used === FREE_ITEM_LIMIT
        ? t('freeLimit.fullNow')
        : null;
  return (
    <Card className="gap-2">
      <View className="flex-row items-center justify-between gap-3">
        <Text variant="label" weight="600" numberOfLines={1} className="shrink">
          {t('freeLimit.used')}
        </Text>
        <Text variant="label" tone="ink-600" tabular>
          {t('freeLimit.ofLimit', { count: used, limit: FREE_ITEM_LIMIT })}
        </Text>
      </View>
      <View
        className="flex-row gap-1"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length: FREE_ITEM_LIMIT }, (_, i) => (
          <View
            key={i}
            className={`h-1.5 flex-1 rounded-pill ${i >= used ? 'bg-line' : near ? 'bg-expiring-dot' : 'bg-covered-dot'}`}
          />
        ))}
      </View>
      {line ? (
        <Text variant="caption" tone="ink-600">
          {line}
        </Text>
      ) : null}
    </Card>
  );
}
