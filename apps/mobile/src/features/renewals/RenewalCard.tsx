import { formatDate } from '@sambhal/shared';
import { createElement } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { StatusChip, Text, useTight, useUi } from '@/ui';
import { datePill, renewalChip, renewalIcon, renewalSubtitle } from './look';
import type { RenewalNow } from './model';

/** Renewal card (Designs/Renewals): round icon, title, item · provider, status chip, date pill */
export function RenewalCard({
  r,
  today,
  onPress,
  doneView,
}: {
  r: RenewalNow;
  today: string;
  onPress: () => void;
  /** On the Done tab: "Renewed 16 Dec 2025" instead of the chip */
  doneView?: boolean;
}) {
  const { t, language } = useUi();
  const tight = useTight();
  const { name, palette } = useTheme();
  const sub = renewalSubtitle(r, t);
  const chip = doneView ? null : renewalChip(r, t, language);
  const done =
    doneView && r.last_done_on
      ? t('renewals.renewedOn', { date: formatDate(r.last_done_on, language) })
      : null;
  const pill = datePill(r.due_on, today, language);
  const due = doneView ? null : (
    <View className="rounded-pill bg-surface-2 px-3 py-1.5">
      <Text variant="label" weight="600" tone="ink-600" tabular>
        {pill}
      </Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        r.title,
        sub,
        chip?.label ?? done,
        doneView ? null : formatDate(r.due_on, language),
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      className={`flex-row items-center gap-4 rounded-lg bg-surface p-4 active:opacity-90 ${name === 'highContrast' ? 'border border-ink-900' : ''}`}
    >
      <View
        className="h-14 w-14 items-center justify-center rounded-pill bg-surface-2"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {createElement(renewalIcon(r), { size: 24, color: palette.ink900, strokeWidth: 1.75 })}
      </View>
      <View className="flex-1 gap-1">
        <Text variant="headline" numberOfLines={2}>
          {r.title}
        </Text>
        {sub ? (
          <Text variant="body" tone="ink-600" numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
        {chip || (tight && due) ? (
          <View className="mt-1 flex-row flex-wrap items-center gap-2">
            {chip ? <StatusChip status={chip.status} label={chip.label} /> : null}
            {tight ? due : null}
          </View>
        ) : null}
        {done ? (
          <Text variant="label" tone="ink-600">
            {done}
          </Text>
        ) : null}
      </View>
      {tight ? null : due}
    </Pressable>
  );
}
