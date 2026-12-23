// Every extra-private thing in one place (Designs/Private things, - Empty, - Locked), opened from
// Privacy and consents. A phone without the key shows how many there are and leads to opening them.
import { formatDate, type Translate } from '@sambhal/shared';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { ItemIcon } from '@/features/items/ItemIcon';
import { inactiveLabel } from '@/features/items/look';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, IconButton, Text, useUi } from '@/ui';
import { ArrowLeft, ChevronRight, Info, KeyRound, Lock } from '@/ui/icons';
import { usePrivateKey } from './key';
import { type PrivateThing, privateThings } from './list';

/** Days are counted out loud only when it's close */
const SOON_DAYS = 90;

function when(thing: PrivateThing, t: Translate, language: 'en' | 'hi'): string {
  if (thing.inactive) return inactiveLabel(thing, t);
  if (!thing.next) return t('private.noDates');
  const { kind, on, daysLeft } = thing.next;
  const date = formatDate(on, language);
  if (daysLeft < 0) return t(kind === 'due' ? 'private.wasDue' : 'private.ended', { date });
  const words = t(kind === 'due' ? 'private.due' : 'private.expires', { date });
  if (daysLeft > SOON_DAYS) return words;
  return `${words} · ${daysLeft === 0 ? t('private.today') : t('status.daysLeft', { count: daysLeft })}`;
}

function Round({ children }: { children: React.ReactNode }) {
  return (
    <View className="h-10 w-10 items-center justify-center rounded-pill bg-surface-2">
      {children}
    </View>
  );
}

export function PrivateListScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  const today = useToday();
  const hasKey = usePrivateKey((s) => s.key !== null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const { open, locked } = useMemo(() => privateThings(db, today), [version, today]);

  const header = (
    <View className="flex-row items-center gap-4 pt-4">
      <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
      <Text accessibilityRole="header" variant="title" className="flex-1">
        {t('private.listTitle')}
      </Text>
    </View>
  );

  if (!open.length && !locked) {
    return (
      <SafeAreaView className="flex-1">
        <ScrollView contentContainerClassName="grow gap-6 px-5 pb-6">
          {header}
          <View className="flex-1 justify-center gap-6 py-4">
            <View className="items-center gap-3">
              <View className="h-20 w-20 items-center justify-center rounded-pill bg-brand-50">
                <Lock size={36} color={palette.brand700} strokeWidth={1.75} />
              </View>
              <Text accessibilityRole="header" variant="title" className="text-center">
                {t('private.emptyTitle')}
              </Text>
              <Text variant="body" tone="ink-600" className="text-center">
                {t('private.emptyBody')}
              </Text>
            </View>
            <Card className="gap-3">
              {([1, 2, 3] as const).map((n) => (
                <View key={n} className="flex-row items-center gap-3">
                  <View className="h-8 w-8 items-center justify-center rounded-pill bg-brand-50">
                    <Text variant="label" weight="600" tone="brand-700">
                      {n}
                    </Text>
                  </View>
                  <Text variant="body" className="flex-1">
                    {t(`private.how${n}`)}
                  </Text>
                </View>
              ))}
            </Card>
          </View>
          <Button label={t('private.choose')} block onPress={() => router.navigate('/items')} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10">
        {header}
        {locked ? (
          <>
            <View className="gap-4 rounded-lg bg-expiring-50 p-5">
              <View className="flex-row gap-3">
                <Lock size={20} color={palette.expiring700} strokeWidth={1.75} />
                <View className="flex-1 gap-1">
                  <Text variant="headline" tone="expiring-700">
                    {t('private.lockedListTitle')}
                  </Text>
                  <Text variant="body" tone="expiring-700">
                    {t('private.lockedListBody', { count: locked })}
                  </Text>
                </View>
              </View>
              <Button
                label={t('private.openThem', { count: locked })}
                block
                onPress={() => router.push('/private/open')}
              />
            </View>
            {/* The card above says how many: a screen reader needn't hear each one */}
            <Card
              className="py-0"
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
            >
              {Array.from({ length: Math.min(locked, 10) }, (_, i) => (
                <View
                  key={i}
                  className={`flex-row items-center gap-3 py-5 ${i ? 'border-t border-line' : ''}`}
                >
                  <Round>
                    <Lock size={20} color={palette.ink600} strokeWidth={1.75} />
                  </Round>
                  <View className="flex-1 gap-1.5">
                    <Text variant="headline">{t('private.lockedThing')}</Text>
                    <View className="h-3 w-36 rounded-pill bg-surface-2" />
                  </View>
                </View>
              ))}
            </Card>
          </>
        ) : (
          <Text variant="body" tone="ink-600">
            {t('private.listIntro')}
          </Text>
        )}

        {open.length ? (
          <View className="gap-2">
            <Text variant="label" tone="ink-600" accessibilityRole="header">
              {t('private.listCount', { count: open.length })}
            </Text>
            <Card className="py-0">
              {open.map((thing, i) => {
                const sub = when(thing, t, language);
                return (
                  <Pressable
                    key={thing.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${thing.name}, ${sub}`}
                    onPress={() =>
                      router.push({ pathname: '/items/[id]', params: { id: thing.id } })
                    }
                    className={`flex-row items-center gap-3 py-5 active:opacity-90 ${i ? 'border-t border-line' : ''}`}
                  >
                    <Round>
                      <ItemIcon
                        name={thing.name}
                        category={thing.category}
                        size={20}
                        color={palette.ink900}
                      />
                    </Round>
                    <View className="flex-1 gap-0.5">
                      <Text variant="headline" numberOfLines={2}>
                        {thing.name}
                      </Text>
                      <Text variant="body" tone="ink-600" tabular>
                        {sub}
                      </Text>
                    </View>
                    <Lock size={16} color={palette.brand700} strokeWidth={1.75} />
                    <ChevronRight size={20} color={palette.ink600} />
                  </Pressable>
                );
              })}
            </Card>
          </View>
        ) : null}

        {hasKey ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/private/new-code')}
            className="flex-row items-center gap-3 rounded-lg bg-surface p-5 active:opacity-90"
          >
            <Round>
              <KeyRound size={20} color={palette.ink900} strokeWidth={1.75} />
            </Round>
            <View className="flex-1 gap-0.5">
              <Text variant="headline">{t('private.newCode')}</Text>
              <Text variant="body" tone="ink-600">
                {t('private.newCodeHint')}
              </Text>
            </View>
            <ChevronRight size={20} color={palette.ink600} />
          </Pressable>
        ) : null}

        {locked ? null : (
          <View className="flex-row gap-3 rounded-lg border border-line bg-surface-2 p-5">
            <Info size={20} color={palette.ink600} strokeWidth={1.75} />
            <Text variant="body" tone="ink-600" className="flex-1">
              {t('private.howTo')}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
