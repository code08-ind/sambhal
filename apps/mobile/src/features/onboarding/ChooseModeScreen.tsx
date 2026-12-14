// Choose mode, step 1 of 3 (Designs/Choose mode, FR-AUTH-3). The choice applies on Continue.
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type UiMode, usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, useUi } from '@/ui';
import { Check } from '@/ui/icons';
import { OnboardingHeader } from './OnboardingHeader';

function StandardPreview() {
  return (
    <View className="w-20 gap-1.5 rounded-md border border-line bg-canvas p-1.5">
      <View className="h-8 justify-between rounded-sm bg-brand-end p-1.5">
        <View className="h-1 w-6 rounded-pill bg-white/60" />
        <View className="h-1.5 w-9 rounded-pill bg-white" />
      </View>
      <View className="flex-row gap-1.5">
        <View className="h-4 flex-1 rounded-pill bg-surface" />
        <View className="h-4 flex-1 rounded-pill bg-surface" />
      </View>
      {[0, 1, 2].map((i) => (
        <View key={i} className="h-2.5 rounded-pill bg-surface" />
      ))}
    </View>
  );
}

function SimplePreview() {
  const { t } = useUi();
  // Fixed tiny type: a picture of the Simple Home, hidden from screen readers, not text to read
  const tiny = { fontSize: 8, lineHeight: 12 };
  return (
    <View className="w-20 gap-1.5 rounded-md border border-line bg-canvas p-1.5">
      <View className="h-7 justify-center rounded-sm bg-brand-end px-1.5">
        <Text variant="caption" weight="600" tone="on-brand" style={tiny} numberOfLines={1}>
          {t('onboarding.previewAdd')}
        </Text>
      </View>
      {(['onboarding.previewThings', 'onboarding.previewHelp'] as const).map((k) => (
        <View key={k} className="h-7 justify-center rounded-sm bg-surface px-1.5">
          <Text variant="caption" weight="600" style={tiny} numberOfLines={1}>
            {t(k)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function ModeCard({
  title,
  body,
  selected,
  onPress,
  preview,
}: {
  title: string;
  body: string;
  selected: boolean;
  onPress: () => void;
  preview: ReactNode;
}) {
  const { name, palette } = useTheme();
  const selectedBorder = name === 'dark' ? 'border-brand-600' : 'border-ink-900';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${body}`}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`flex-row items-center gap-5 rounded-lg border-2 bg-surface p-5 ${selected ? selectedBorder : 'border-line'} active:opacity-90`}
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {preview}
      </View>
      <View className="flex-1 gap-1">
        <Text variant="title">{title}</Text>
        <Text variant="body" tone="ink-600">
          {body}
        </Text>
      </View>
      {selected ? (
        <View className="h-7 w-7 items-center justify-center rounded-pill bg-brand-600">
          <Check size={16} color={palette.surface} strokeWidth={3} />
        </View>
      ) : null}
    </Pressable>
  );
}

export function ChooseModeScreen() {
  const { t } = useUi();
  const current = usePrefs((s) => s.uiMode);
  const [mode, setMode] = useState<UiMode>(current);
  const next = () => router.push('/onboarding/own');

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-5 pb-6">
        <OnboardingHeader step={1} onSkip={next} />
        <Text accessibilityRole="header" variant="display" className="mt-6">
          {t('onboarding.modeTitle')}
        </Text>
        <View accessibilityRole="radiogroup" className="mt-6 gap-4">
          <ModeCard
            title={t('onboarding.modeStandard')}
            body={t('onboarding.modeStandardBody')}
            selected={mode === 'standard'}
            onPress={() => setMode('standard')}
            preview={<StandardPreview />}
          />
          <ModeCard
            title={t('onboarding.modeSimple')}
            body={t('onboarding.modeSimpleBody')}
            selected={mode === 'simple'}
            onPress={() => setMode('simple')}
            preview={<SimplePreview />}
          />
        </View>
        <Text variant="body" tone="ink-600" className="mt-5 text-center">
          {t('onboarding.modeNote')}
        </Text>
        <View className="min-h-8 flex-1" />
        <Button
          label={t('onboarding.continue')}
          onPress={() => {
            usePrefs.getState().setUiMode(mode);
            next();
          }}
          block
        />
      </ScrollView>
    </SafeAreaView>
  );
}
