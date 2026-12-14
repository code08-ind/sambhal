// "Reminders  Edit" card with one pale chip per reminder (Designs/Add renewal, Renewal Detail).
import type { TFunction } from 'i18next';
import { Pressable, View } from 'react-native';
import { Card, Text, useUi } from '@/ui';

export function offsetLabel(t: TFunction, offset: number, style: 'chip' | 'row'): string {
  if (offset === 0) return style === 'chip' ? t('reminders.chipOnDay') : t('reminders.onTheDay');
  return style === 'chip'
    ? t('reminders.chipDays', { count: offset })
    : t('reminders.daysBefore', { count: offset });
}

export function ReminderChips({
  offsets,
  onEdit,
  title,
  bare,
}: {
  offsets: readonly number[];
  onEdit: () => void;
  title?: string;
  /** Without its own card (inside another card) */
  bare?: boolean;
}) {
  const { t } = useUi();
  const heading = title ?? t('renewalForm.reminders');
  const body = (
    <View className="gap-3">
      <View className="flex-row items-center justify-between gap-3">
        <Text variant="headline" accessibilityRole="header">
          {heading}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('reminders.edit')}: ${heading}`}
          onPress={onEdit}
          hitSlop={12}
          className="min-h-11 justify-center"
        >
          <Text variant="label" weight="600" tone="brand-700">
            {t('reminders.edit')}
          </Text>
        </Pressable>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {offsets.length ? (
          [...offsets]
            .sort((a, b) => b - a)
            .map((o) => (
              <View key={o} className="min-h-8 justify-center rounded-pill bg-brand-50 px-3">
                <Text variant="label" weight="600" tone="brand-700">
                  {offsetLabel(t, o, 'chip')}
                </Text>
              </View>
            ))
        ) : (
          <Text variant="body" tone="ink-600">
            {t('reminders.off')}
          </Text>
        )}
      </View>
    </View>
  );
  return bare ? body : <Card>{body}</Card>;
}
