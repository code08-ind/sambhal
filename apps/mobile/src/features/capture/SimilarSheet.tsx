// Duplicate warning (Designs/Duplicate warning; FR-CAP-9): a saved bill has the same shop, date and
// amount. Unlike the exact same file (DuplicateSheet), it can be saved anyway.
import { formatDate, formatMoney, localDay } from '@sambhal/shared';
import { View } from 'react-native';
import type { ItemFields, SimilarItem } from '@/features/items/model';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, useUi } from '@/ui';
import { Check, Minus, TriangleAlert } from '@/ui/icons';

export function SimilarSheet({
  fields,
  similar,
  onOpen,
  onDiscard,
  onSave,
  onClose,
}: {
  /** What is about to be saved */
  fields: ItemFields;
  similar: SimilarItem;
  onOpen: () => void;
  onDiscard: () => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const { item, sameName } = similar;
  const lines = (f: Pick<ItemFields, 'name' | 'store_name' | 'purchase_date' | 'price_paise'>) => [
    { text: f.name.trim(), same: sameName },
    { text: f.store_name?.trim() ?? '', same: true },
    { text: formatDate(f.purchase_date!, language), same: true },
    { text: formatMoney(f.price_paise!), same: true },
  ];
  const cards = [
    { title: t('duplicate.new'), rows: lines(fields), saved: false },
    {
      title: t('duplicate.savedOn', { date: formatDate(localDay(item.created_at), language) }),
      rows: lines(item),
      saved: true,
    },
  ];
  return (
    <BottomSheet visible onClose={onClose} title={t('duplicate.similarTitle')}>
      <View className="gap-4">
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-pill bg-expiring-50">
            <TriangleAlert size={22} color={palette.expiring700} />
          </View>
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('duplicate.similarBody', { count: sameName ? 4 : 3 })}
          </Text>
        </View>
        <View className="flex-row gap-2">
          {cards.map((c) => (
            <View
              key={c.title}
              className={`flex-1 gap-2 rounded-lg border p-4 ${c.saved ? 'border-covered-600 bg-covered-50' : 'border-line bg-surface-2'}`}
            >
              <Text
                variant="label"
                tone={c.saved ? 'covered-600' : 'ink-600'}
                // Two lines in both, so the rows beneath stand level
                style={{ minHeight: 36 }}
              >
                {c.title}
              </Text>
              {c.rows.map((r, i) => {
                const Mark = r.same ? Check : Minus;
                return (
                  <View
                    key={i}
                    accessible
                    accessibilityLabel={`${r.text}, ${t(r.same ? 'duplicate.matches' : 'duplicate.differs')}`}
                    className="flex-row items-start gap-2"
                  >
                    <View className="pt-1">
                      <Mark size={16} color={r.same ? palette.covered600 : palette.ink600} />
                    </View>
                    <Text variant="body" tabular className="flex-1">
                      {r.text}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
        <View className="gap-3">
          <Button label={t('duplicate.discard')} block onPress={onDiscard} />
          <Button label={t('duplicate.open')} variant="secondary" block onPress={onOpen} />
          <Button label={t('duplicate.saveAnyway')} variant="ghost" block onPress={onSave} />
        </View>
      </View>
    </BottomSheet>
  );
}
