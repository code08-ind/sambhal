// Add by voice (Designs/Voice add; FR-CAP-8): say it, see what was understood, then check it in the
// same form as a scanned bill. Nothing is saved from here.
import { type BillFields, formatDate, formatMoney, readSpoken } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useToday } from '@/data/changes';
import { useCapture } from '@/features/capture/draft';
import { ItemIcon } from '@/features/items/ItemIcon';
import { guessCategory } from '@/features/items/look';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import {
  Button,
  Card,
  GradientCard,
  IconButton,
  SegmentedControl,
  Text,
  useLarge,
  useUi,
} from '@/ui';
import {
  CalendarIcon,
  Check,
  IndianRupee,
  type LucideIcon,
  Mic,
  RotateCw,
  ShieldCheck,
  Store,
  X,
} from '@/ui/icons';
import { useVoice } from './useVoice';

function Detail({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <View className="min-h-11 max-w-full flex-row items-center gap-2 rounded-pill border border-line bg-surface px-4 py-2">
      {icon}
      <Text variant="body" weight="500" className="shrink">
        {label}
      </Text>
    </View>
  );
}

export function VoiceScreen() {
  const { t, language: appLanguage } = useUi();
  const large = useLarge();
  const { palette } = useTheme();
  const today = useToday();
  const still = useReducedMotion();
  const [language, setLanguage] = useState<Language>(appLanguage);
  const { phase, words, problem, level, start, stop, speakIn } = useVoice(appLanguage);
  const found = useMemo(() => readSpoken(words, today), [words, today]);
  const listening = phase === 'listening';

  const lengthOf = (months: number) =>
    months % 12
      ? t('review.months', { count: months })
      : t('itemForm.years', { count: months / 12 });
  const icon = (Icon: LucideIcon) => <Icon size={18} color={palette.brand700} />;
  const details = [
    found.name && (
      <Detail
        key="name"
        icon={
          <ItemIcon
            name={found.name.value}
            category={guessCategory(found.name.value) ?? 'other'}
            size={18}
            color={palette.brand700}
          />
        }
        label={found.name.value}
      />
    ),
    found.store && <Detail key="store" icon={icon(Store)} label={found.store.value} />,
    found.date && (
      <Detail
        key="date"
        icon={icon(CalendarIcon)}
        label={formatDate(found.date.value, appLanguage)}
      />
    ),
    found.total && (
      <Detail key="total" icon={icon(IndianRupee)} label={formatMoney(found.total.value)} />
    ),
    found.months && (
      <Detail
        key="months"
        icon={icon(ShieldCheck)}
        label={t('voice.warranty', { length: lengthOf(found.months.value) })}
      />
    ),
  ].filter(Boolean);

  function check() {
    const { name, months, ...rest } = found;
    const fields: BillFields = rest;
    useCapture.getState().set({
      source: 'voice',
      fileUri: null,
      mime: 'application/pdf', // unused: there is no file
      name: '',
      pages: 0,
      bytes: 0,
      sha: '',
      previewUri: null,
      fields,
      text: null, // the sentence itself isn't kept
      read: 'read',
      duplicate: null,
      said: { name, months: months?.value },
    });
    router.replace('/capture/review');
  }

  const ring = (size: number, opacity: number, reach: number) => (
    <View
      className="absolute rounded-pill bg-covered-dot"
      style={{
        width: size,
        height: size,
        opacity,
        transform: [{ scale: still ? 1 : 1 + level * reach }],
      }}
    />
  );

  return (
    <SafeAreaView className="flex-1">
      <View className="flex-row flex-wrap items-center gap-3 px-4 pt-4">
        <IconButton icon={X} label={t('common.close')} onPress={() => goBack()} />
        <Text
          accessibilityRole="header"
          variant="headline"
          className={large ? 'min-w-[70%] flex-1' : 'flex-1'}
        >
          {t('voice.title')}
        </Text>
        <SegmentedControl<Language>
          label={t('voice.language')}
          value={language}
          onChange={(l) => {
            if (l === language) return;
            setLanguage(l);
            speakIn(l);
          }}
          options={[
            { value: 'en', label: 'English' },
            { value: 'hi', label: 'हिंदी' },
          ]}
        />
      </View>

      <ScrollView contentContainerClassName="grow gap-4 px-4 pb-6">
        <View className="h-64 items-center justify-center">
          {listening ? (
            <>
              {ring(176, 0.16, 0.35)}
              {ring(144, 0.24, 0.25)}
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(listening ? 'voice.stop' : 'voice.start')}
            onPress={listening ? stop : start}
            className="h-28 w-28 overflow-hidden rounded-pill active:opacity-90"
          >
            <GradientCard flush className="h-28 w-28 items-center justify-center rounded-pill">
              {/* In a View, or the gradient is drawn over it on the web */}
              <View>
                <Mic size={44} color="#FFFFFF" strokeWidth={1.75} />
              </View>
            </GradientCard>
          </Pressable>
        </View>

        {problem ? (
          <Card className="gap-3">
            <Text variant="body" accessibilityRole="alert">
              {t(`voice.error.${problem}`)}
            </Text>
            {problem === 'denied' && Platform.OS !== 'web' ? (
              <Button
                label={t('voice.openSettings')}
                variant="tonal"
                onPress={() => void Linking.openSettings()}
              />
            ) : null}
          </Card>
        ) : words || listening ? (
          <Card className="gap-2">
            <View className="flex-row items-center gap-2">
              {listening ? <View className="h-2 w-2 rounded-pill bg-covered-dot" /> : null}
              <Text variant="label" tone="ink-600">
                {t(listening ? 'voice.listening' : 'voice.heard')}
              </Text>
            </View>
            {words ? (
              // Read out only at the end: the microphone would hear it
              <Text variant="title" accessibilityLiveRegion={listening ? 'none' : 'polite'}>
                {`“${words}”`}
              </Text>
            ) : (
              <Text variant="body" tone="ink-600">
                {t('voice.example')}
              </Text>
            )}
          </Card>
        ) : (
          <Card className="gap-3">
            <Text variant="title">{t('voice.tapToSpeak')}</Text>
            <Text variant="body">{t('voice.example')}</Text>
            <Text variant="caption" tone="ink-600">
              {t('voice.privacy')}
            </Text>
          </Card>
        )}

        {details.length ? (
          <View className="gap-2">
            <Text variant="label" tone="ink-600">
              {t('voice.detected')}
            </Text>
            <View className="flex-row flex-wrap gap-2">{details}</View>
          </View>
        ) : phase === 'done' ? (
          <Text variant="body" tone="ink-600">
            {t('voice.nothingFound')}
          </Text>
        ) : null}
      </ScrollView>

      <View className="flex-row gap-3 px-4 pb-2 pt-3">
        {phase === 'done' ? (
          <>
            <View className="flex-1">
              <Button
                label={t('voice.tryAgain')}
                variant="secondary"
                block
                icon={<RotateCw size={18} color={palette.ink900} />}
                onPress={start}
              />
            </View>
            <View className="flex-1">
              <Button
                label={t('voice.looksRight')}
                block
                icon={<Check size={18} color={palette.onPrimary} />}
                onPress={check}
              />
            </View>
          </>
        ) : (
          <View className="flex-1">
            <Button
              label={t('review.typeInstead')}
              variant="secondary"
              block
              onPress={() => router.replace('/items/new')}
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
