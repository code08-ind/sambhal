// Duplicate warning - Same file (Design Doc 6.4): the exact file is already in the vault, so there
// is no "Save anyway" (the database keeps one copy per vault).
import { formatDate, formatMoney, localDay } from '@sambhal/shared';
import { View } from 'react-native';
import { ItemIcon } from '@/features/items/ItemIcon';
import { guessCategory } from '@/features/items/look';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, useUi } from '@/ui';
import { FileCheck } from '@/ui/icons';
import type { Duplicate } from './draft';

export function DuplicateSheet({
  duplicate,
  onOpen,
  onDiscard,
}: {
  duplicate: Duplicate;
  onOpen: () => void;
  onDiscard: () => void;
}) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const sub = [
    duplicate.store,
    duplicate.date ? formatDate(duplicate.date, language) : null,
    duplicate.price !== null ? formatMoney(duplicate.price) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <BottomSheet visible onClose={onDiscard} title={t('duplicate.title')}>
      <View className="gap-4">
        <View className="flex-row items-start gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-pill bg-covered-50">
            <FileCheck size={22} color={palette.covered600} />
          </View>
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('duplicate.body', { date: formatDate(localDay(duplicate.savedAt), language) })}
          </Text>
        </View>
        {duplicate.itemName ? (
          <View className="flex-row items-center gap-3 rounded-lg border border-line bg-surface-2 p-4">
            <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface">
              <ItemIcon
                name={duplicate.itemName}
                category={guessCategory(duplicate.itemName) ?? 'other'}
                size={22}
                color={palette.brand700}
              />
            </View>
            <View className="flex-1 gap-1">
              <Text variant="headline">{duplicate.itemName}</Text>
              {sub ? (
                <Text variant="body" tone="ink-600" tabular>
                  {sub}
                </Text>
              ) : null}
            </View>
            <View className="rounded-pill bg-covered-50 px-3 py-1">
              <Text variant="label" tone="covered-600">
                {t('duplicate.sameFile')}
              </Text>
            </View>
          </View>
        ) : null}
        <View className="gap-3">
          {duplicate.itemId ? <Button label={t('duplicate.open')} block onPress={onOpen} /> : null}
          <Button label={t('duplicate.discard')} variant="secondary" block onPress={onDiscard} />
        </View>
        <Text variant="caption" tone="ink-600" className="text-center">
          {t('duplicate.hint')}
        </Text>
      </View>
    </BottomSheet>
  );
}
