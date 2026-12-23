// The big rows of Simple Mode (Design Doc 6.10): round icon and one label, at least 72 tall.
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { PressCard, GradientCard, Text } from '@/ui';
import { ChevronRight, type LucideIcon } from '@/ui/icons';

export function BigButton({
  icon: Icon,
  glyph,
  label,
  hint,
  onPress,
  brand,
  chevron,
  centred,
}: {
  icon?: LucideIcon;
  /** Letters in place of an icon ("Aa") */
  glyph?: string;
  label: string;
  hint?: string;
  onPress: () => void;
  /** The main action: brand green */
  brand?: boolean;
  chevron?: boolean;
  /** Icon and words in the middle: a button at the end of a list */
  centred?: boolean;
}) {
  const { palette, name } = useTheme();
  // No gradients in high contrast (Design Doc 2.3)
  const gradient = brand && name !== 'highContrast';
  const onBrand = brand ? (gradient ? '#FFFFFF' : palette.onPrimary) : null;
  const tone = brand ? (gradient ? 'on-brand' : 'on-primary') : 'ink-900';
  const row: ReactNode = (
    <View
      className={`min-h-[64px] flex-row items-center gap-4 px-4 py-3 ${centred ? 'justify-center' : ''}`}
    >
      <View
        className={`h-11 w-11 items-center justify-center rounded-pill ${brand ? 'bg-white' : 'bg-surface-2'}`}
      >
        {Icon ? (
          <Icon size={24} color={brand ? '#111214' : palette.ink900} strokeWidth={1.75} />
        ) : (
          <Text variant="label" weight="600" maxFontSizeMultiplier={1}>
            {glyph}
          </Text>
        )}
      </View>
      <View className={centred ? 'shrink' : 'flex-1'}>
        <Text variant="headline" tone={tone}>
          {label}
        </Text>
        {hint ? (
          <Text variant="label" tone={brand ? tone : 'ink-600'}>
            {hint}
          </Text>
        ) : null}
      </View>
      {chevron ? <ChevronRight size={24} color={onBrand ?? palette.ink600} /> : null}
    </View>
  );
  return (
    <PressCard
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={onPress}
      className="active:opacity-90"
    >
      {gradient ? (
        <GradientCard flush>{row}</GradientCard>
      ) : (
        <View
          className={`rounded-lg ${brand ? 'bg-primary' : 'bg-surface'} ${name === 'highContrast' ? 'border border-ink-900' : ''}`}
        >
          {row}
        </View>
      )}
    </PressCard>
  );
}
