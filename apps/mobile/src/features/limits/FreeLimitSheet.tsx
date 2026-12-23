// Free limit reached (Designs/Free limit reached): shown when the item just saved is the first one
// over what the free plan backs up. Later ones get a short toast, and all of them keep a
// "Not backed up" chip. Lives at the root, over whichever screen comes after saving.
import { FREE_ITEM_LIMIT, formatDate, formatMoney, localToday } from '@sambhal/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { create } from 'zustand';
import { db } from '@/db/client';
import { ItemIcon } from '@/features/items/ItemIcon';
import { getItem } from '@/features/items/model';
import { paid, usePlan } from '@/features/plans/model';
import { countsTowardsLimit, liveItemCount } from '@/sync/requeue';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, StatusChip, Text, toast, useUi } from '@/ui';
import { Check, CloudOff, Info } from '@/ui/icons';

const useFreeLimit = create<{ itemId: string | null; count: number }>(() => ({
  itemId: null,
  count: 0,
}));

/** Call after saving a new item. True when it is over the limit (and the user has been told). */
export function tellIfOverLimit(itemId: string, toastText: string): boolean {
  if (paid(usePlan.getState().status) || !countsTowardsLimit(db, itemId)) return false;
  const count = liveItemCount(db);
  if (count <= FREE_ITEM_LIMIT) return false;
  if (count === FREE_ITEM_LIMIT + 1) useFreeLimit.setState({ itemId, count });
  else toast({ message: toastText });
  return true;
}

export function FreeLimitSheet() {
  const { t, language } = useUi();
  const { palette, name } = useTheme();
  const { itemId, count } = useFreeLimit();
  const item = itemId ? getItem(db, itemId, localToday())?.item : null;
  if (!item) return null;
  const close = () => useFreeLimit.setState({ itemId: null });
  const sub = [
    item.store_name,
    item.purchase_date ? formatDate(item.purchase_date, language) : null,
    item.price_paise !== null ? formatMoney(item.price_paise) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <BottomSheet
      visible
      onClose={close}
      title={t('freeLimit.title')}
      badge={
        <View className="h-14 w-14 items-center justify-center rounded-pill bg-expiring-50">
          <CloudOff size={26} color={palette.expiring700} strokeWidth={1.75} />
        </View>
      }
    >
      <View className="gap-4">
        <Text variant="body" tone="ink-600">
          {t('freeLimit.body', { limit: FREE_ITEM_LIMIT, count })}
        </Text>
        <View className="flex-row items-start gap-4 rounded-lg bg-surface-2 p-4">
          <View className="h-11 w-11 items-center justify-center rounded-md bg-surface">
            <ItemIcon
              name={item.name}
              category={item.category}
              size={22}
              color={name === 'dark' ? palette.brand600 : palette.ink900}
            />
          </View>
          <View className="flex-1 gap-1">
            <Text variant="headline">{item.name}</Text>
            {sub ? (
              <Text variant="body" tone="ink-600" tabular>
                {sub}
              </Text>
            ) : null}
            <View className="mt-1">
              <StatusChip status="expiring" label={t('freeLimit.notBacked')} />
            </View>
          </View>
        </View>
        <View className="gap-3">
          {(['still', 'backsUp', 'lose'] as const).map((key) => (
            <View key={key} className="flex-row items-start gap-3">
              <View
                className={`h-6 w-6 items-center justify-center rounded-pill ${key === 'lose' ? 'bg-surface-2' : 'bg-covered-50'}`}
              >
                {key === 'lose' ? (
                  <Info size={14} color={palette.ink600} />
                ) : (
                  <Check size={14} color={palette.covered600} />
                )}
              </View>
              <Text variant="body" tone={key === 'lose' ? 'ink-600' : 'ink-900'} className="flex-1">
                {t(`freeLimit.${key}`)}
              </Text>
            </View>
          ))}
        </View>
        <View className="gap-2">
          <Button
            label={t('freeLimit.plans')}
            block
            onPress={() => {
              close();
              router.push('/plans');
            }}
          />
          <Button label={t('freeLimit.notNow')} variant="secondary" block onPress={close} />
        </View>
        <Text variant="caption" tone="ink-600" className="text-center">
          {t('freeLimit.plusLine')}
        </Text>
      </View>
    </BottomSheet>
  );
}
