// A thing in Simple Mode (Designs/Simple Mode - My things): its name and one plain line on cover.
import type { TFunction } from 'i18next';
import { View } from 'react-native';
import { ItemIcon } from '@/features/items/ItemIcon';
import type { CoverageNow, ItemSummary } from '@/features/items/model';
import { useTheme } from '@/theme/ThemeProvider';
import { PressCard, Text, type Tone, useUi } from '@/ui';
import { ChevronRight } from '@/ui/icons';

type Look = { text: string; tone: Tone; dot: string | null };

const looks = {
  covered: { tone: 'covered-600', dot: 'bg-covered-dot' },
  expiring: { tone: 'expiring-700', dot: 'bg-expiring-dot' },
  expired: { tone: 'expired-700', dot: 'bg-expired-dot' },
} as const;

/** "Warranty ends in 20 days", "Covered for 2 years", "Covered", "Warranty over", "No warranty saved" */
export function coverLine(lead: CoverageNow | null, t: TFunction): Look {
  const none: Look = { text: t('simple.noWarranty'), tone: 'ink-600', dot: null };
  if (!lead) return none;
  const look = looks[lead.status];
  if (lead.kind === 'return_window') {
    // Not a warranty: worth saying only while something can still be returned
    if (lead.status === 'expired') return none;
    const text =
      lead.daysLeft === 0
        ? t('home.returnToday')
        : t('home.returnInDays', { count: lead.daysLeft });
    return { ...look, text };
  }
  if (lead.status === 'expired') return { ...look, text: t('simple.over') };
  if (lead.status === 'expiring') {
    const text =
      lead.daysLeft === 0
        ? t('simple.warrantyEndsToday')
        : t('simple.warrantyEnds', { count: lead.daysLeft });
    return { ...look, text };
  }
  // Whole years, allowing two weeks: 723 days reads as 2 years, 400 as 1
  const years = Math.floor((lead.daysLeft + 15) / 365);
  return {
    ...look,
    text: years ? t('simple.coveredYears', { count: years }) : t('simple.covered'),
  };
}

export function ThingRow({ item, onPress }: { item: ItemSummary; onPress: () => void }) {
  const { t } = useUi();
  const { name, palette } = useTheme();
  const cover = coverLine(item.lead, t);
  return (
    <PressCard
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${cover.text}`}
      onPress={onPress}
      className={`min-h-[88px] flex-row items-center gap-3 rounded-lg bg-surface p-3.5 ${name === 'highContrast' ? 'border border-ink-900' : ''}`}
    >
      <View className="h-11 w-11 items-center justify-center rounded-md bg-surface-2">
        <ItemIcon
          name={item.name}
          category={item.category}
          size={26}
          color={name === 'dark' ? palette.brand600 : palette.brand700}
        />
      </View>
      <View className="flex-1 gap-1">
        <Text variant="headline" numberOfLines={3}>
          {item.name}
        </Text>
        <View className="flex-row items-start gap-2">
          {cover.dot ? <View className={`mt-1.5 h-2.5 w-2.5 rounded-pill ${cover.dot}`} /> : null}
          <Text variant="label" weight="600" tone={cover.tone} className="flex-1">
            {cover.text}
          </Text>
        </View>
      </View>
      <ChevronRight size={20} color={palette.ink600} />
    </PressCard>
  );
}
