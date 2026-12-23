import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, useUi } from '@/ui';

export const STEPS = 4;

/** Four progress segments (filled up to `step`) and Skip, as on Choose mode, What do you own, Allow notifications */
export function OnboardingHeader({ step, onSkip }: { step: number; onSkip?: () => void }) {
  const { t } = useUi();
  const { name } = useTheme();
  return (
    <View className="flex-row items-center gap-3 pt-2">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('onboarding.step', { step, total: STEPS })}
        accessibilityValue={{ min: 0, max: STEPS, now: step }}
        className="flex-1 flex-row gap-1"
      >
        {Array.from({ length: STEPS }, (_, i) => (
          <View
            key={i}
            className={`h-1.5 flex-1 rounded-pill ${i < step ? 'bg-brand-600' : 'bg-line'}`}
          />
        ))}
      </View>
      {onSkip ? (
        <Pressable
          accessibilityRole="button"
          onPress={onSkip}
          className="min-h-12 min-w-12 items-end justify-center"
        >
          <Text variant="body" weight="500" tone={name === 'dark' ? 'brand-600' : 'ink-600'}>
            {t('onboarding.skip')}
          </Text>
        </Pressable>
      ) : (
        <View className="min-h-12" />
      )}
    </View>
  );
}
