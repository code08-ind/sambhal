// Notifications (Designs/Notifications), from the bell on Home
import { formatDate, formatTime, localStamp } from '@sambhal/shared';
import { router } from 'expo-router';
import { createElement } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { initials } from '@/features/family/model';
import { itemIcon } from '@/features/items/look';
import { goBack } from '@/lib/nav';
import { useTheme } from '@/theme/ThemeProvider';
import { IconButton, PressCard, Stagger, Text, useUi } from '@/ui';
import { ArrowLeft, Bell, CalendarClock, ChevronRight, Mail, RotateCcw } from '@/ui/icons';
import { groups, type Notice } from './model';
import { useInbox } from './store';
import { useNotices } from './useNotices';

const round: Record<Notice['kind'], string> = {
  return: 'bg-expired-50',
  coverage: 'bg-surface-2',
  renewal: 'bg-expiring-50',
  bill: 'bg-covered-50',
  family: 'bg-brand-50',
};

function Row({ n, fresh, onPress }: { n: Notice; fresh: boolean; onPress: () => void }) {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const day = formatDate(n.at.slice(0, 10), language);
  const sub = [n.sub, formatTime(n.at.slice(11), language).replace(' ', '\u00a0')]
    .filter(Boolean)
    .join(' · ');
  const icon =
    n.kind === 'return'
      ? RotateCcw
      : n.kind === 'renewal'
        ? CalendarClock
        : n.kind === 'bill'
          ? Mail
          : itemIcon(n.item?.name ?? '', n.item?.category ?? 'other');
  const color =
    n.kind === 'return'
      ? palette.expired700
      : n.kind === 'renewal'
        ? palette.expiring700
        : n.kind === 'bill'
          ? palette.covered600
          : palette.ink900;
  return (
    <PressCard
      accessibilityRole="button"
      accessibilityLabel={[fresh ? t('inbox.new') : null, n.title, sub, day]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-lg bg-surface p-4"
    >
      <View className={`h-11 w-11 items-center justify-center rounded-pill ${round[n.kind]}`}>
        {n.who ? (
          <Text variant="label" weight="600" tone="brand-700">
            {initials(n.who)}
          </Text>
        ) : (
          createElement(icon, { size: 22, color, strokeWidth: 1.75 })
        )}
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text variant="headline" numberOfLines={3}>
          {n.title}
        </Text>
        <Text variant="body" tone="ink-600" numberOfLines={2}>
          {sub}
        </Text>
      </View>
      {fresh ? <View className="h-2.5 w-2.5 rounded-pill bg-covered-dot" /> : null}
      <ChevronRight size={20} color={palette.ink600} />
    </PressCard>
  );
}

export function InboxScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const { list, fresh, today } = useNotices();
  const { open, readAll } = useInbox();
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-3 px-4 pb-10">
        <View className="flex-row items-center gap-3 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('inbox.title')}
          </Text>
          {fresh.size ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => readAll(localStamp(new Date()))}
              className="min-h-11 justify-center px-1"
            >
              <Text variant="label" weight="600" tone="brand-700">
                {t('inbox.markAll')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {list.length ? (
          <Stagger>
            {groups(list, today).flatMap((g) => [
              <Text
                key={g.key}
                accessibilityRole="header"
                variant="label"
                weight="600"
                className="mt-2"
              >
                {t(`inbox.${g.key}`)}
              </Text>,
              ...g.list.map((n) => (
                <Row
                  key={n.id}
                  n={n}
                  fresh={fresh.has(n.id)}
                  onPress={() => {
                    open(n.id);
                    router.push(n.url as never);
                  }}
                />
              )),
            ])}
          </Stagger>
        ) : (
          <View className="mt-20 items-center gap-2 px-4">
            <View className="mb-2 h-16 w-16 items-center justify-center rounded-pill bg-brand-50">
              <Bell size={28} color={palette.brand700} strokeWidth={1.75} />
            </View>
            <Text variant="title">{t('inbox.emptyTitle')}</Text>
            <Text variant="body" tone="ink-600" className="text-center">
              {t('inbox.empty')}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
