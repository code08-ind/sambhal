// Home (Designs/Home; 06_DESIGN_DOC.md section 6.1): greeting, things protected and their value,
// Expiring soon and Renewals due, Needs attention, and the week ahead.
import { addDays, formatDate, formatMoney } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { createElement, useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePrefs } from '@/prefs/store';
import { useSession } from '@/auth/session';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { profiles } from '@/db/schema';
import { ToReviewCard } from '@/features/forwarding/ForwardCard';
import { useItemFilters } from '@/features/items/useItems';
import { listItems } from '@/features/items/model';
import { dueThisMonth, listRenewals } from '@/features/renewals/model';
import { useTheme } from '@/theme/ThemeProvider';
import {
  PressCard,
  Card,
  GradientCard,
  IconButton,
  StatusChip,
  Text,
  ShrinkHeader,
  useShrinkHeader,
  useTabBarSpace,
  useUi,
  Stagger,
} from '@/ui';
import { Bell, ChevronRight, Search, Settings } from '@/ui/icons';
import { NoticeCard } from '@/features/notices/NoticeCard';
import { OfflineBanner } from '@/features/shell/OfflineBanner';
import { useNotices } from '@/features/inbox/useNotices';
import { AddNameCard } from './AddNameCard';
import { SimpleHomeScreen } from '@/features/simple/SimpleHomeScreen';
import { useOffline, usePendingIds } from '@/sync/offline';
import { EmptyHome } from './EmptyHome';
import { agenda, type AgendaEntry, countByDay, homeSummary, needsAttention } from './agenda';
import { attentionSub, attentionTitle, entryIcon } from './entryText';

/**
 * The first name to greet with, or null. A profile made at sign-up is named after the email
 * ("amit.k" or "preview.1797231057"); only a word that looks like a name is used. A name that someone
 * `typed` is always used: its first word that isn't an initial ("R. K. Sharma").
 */
export function greetName(displayName: string | null | undefined, typed = false): string | null {
  const words = displayName?.trim().split(typed ? /[\s.]+/ : /[\s._-]+/) ?? [];
  const first = (typed ? words.find((w) => w.length > 1) : null) ?? words[0] ?? '';
  if (typed && first.length > 20) return `${first.slice(0, 19)}…`;
  if (!first || (!typed && (first.length > 20 || /[\d@]/.test(first)))) return null;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export const weekday = (date: string) => DAY_KEYS[new Date(`${date}T12:00:00`).getDay()]!;

function Bars() {
  // The hero's decorative bars (Design Doc 6.1): white, the last one faded
  return (
    <View
      className="flex-row items-end gap-1.5"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[14, 20, 26, 32, 38, 44].map((h, i) => (
        <View
          key={h}
          className="w-1.5 rounded-pill bg-white"
          style={{ height: h, opacity: i === 5 ? 0.45 : 1 }}
        />
      ))}
    </View>
  );
}

function AttentionCard({ e, notSynced }: { e: AgendaEntry; notSynced: boolean }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const title = attentionTitle(e, t);
  const sub = attentionSub(e, t);
  return (
    <PressCard
      accessibilityRole="button"
      accessibilityLabel={[title, sub, notSynced ? t('offline.notSynced') : null]
        .filter(Boolean)
        .join(', ')}
      onPress={() => router.push(e.url as never)}
      className="flex-row items-center gap-4 rounded-lg bg-surface p-4"
    >
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
        {createElement(entryIcon(e), { size: 24, color: palette.ink900, strokeWidth: 1.75 })}
      </View>
      <View className="flex-1 gap-1">
        <Text variant="headline" numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text variant="body" tone="ink-600" numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
        {notSynced ? (
          <View className="self-start rounded-pill bg-surface-2 px-3 py-1">
            <Text variant="label" tone="ink-600">
              {t('offline.notSynced')}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="items-center gap-3 self-stretch justify-between py-1">
        <View
          className={`h-2.5 w-2.5 rounded-pill ${e.urgency === 'urgent' || e.urgency === 'past' ? 'bg-expired-dot' : 'bg-expiring-dot'}`}
        />
        <ChevronRight size={20} color={palette.ink600} />
      </View>
    </PressCard>
  );
}

export function HomeScreen() {
  const space = useTabBarSpace();
  const shrink = useShrinkHeader();
  const { t, language, simple } = useUi();
  const offline = useOffline();
  const pending = usePendingIds();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const { fresh } = useNotices();
  const userId = useSession((s) => s.session?.user.id ?? null);
  const email = useSession((s) => s.session?.user.email ?? null);
  const givenName = usePrefs((s) => s.givenName);
  const data = useMemo(() => {
    const items = listItems(db, today);
    const renewals = listRenewals(db, today);
    const entries = agenda(db, today);
    const name = userId
      ? db.select({ n: profiles.display_name }).from(profiles).where(eq(profiles.id, userId)).get()
          ?.n
      : null;
    const typed = !!givenName || (!!email && !!name && name !== email.split('@')[0]);
    return { items, renewals, entries, name: greetName(givenName ?? name, typed) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  }, [today, version, userId, email, givenName]);

  const summary = homeSummary(data.items);
  const attention = needsAttention(data.entries);
  const renewalsDue = dueThisMonth(data.renewals, today).length;
  const byDay = countByDay(data.entries);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const empty = !data.items.length && !data.renewals.length;

  if (simple) return <SimpleHomeScreen name={data.name} attention={attention} />;

  const header = (
    <ShrinkHeader
      header={shrink}
      title={
        <Text
          accessibilityRole="header"
          variant="display"
          numberOfLines={2}
          // Three buttons stand beside it: a usual name still fits on one line
          style={{ fontSize: 21, lineHeight: 28 }}
        >
          {data.name ? t('home.greeting', { name: data.name }) : t('home.hello')}
        </Text>
      }
      actions={
        <>
          <IconButton
            icon={Search}
            label={t('home.search')}
            onPress={() => router.push('/search')}
          />
          <IconButton
            icon={Bell}
            label={fresh.size ? t('inbox.openNew', { count: fresh.size }) : t('inbox.open')}
            badge={fresh.size > 0}
            onPress={() => router.push('/notifications')}
          />
          <IconButton
            icon={Settings}
            label={t('settings.open')}
            onPress={() => router.push('/settings')}
          />
        </>
      }
    />
  );

  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <View className="flex-1">
        {header}
        <Animated.ScrollView
          onScroll={shrink.onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            gap: 16,
            paddingHorizontal: 16,
            paddingTop: shrink.height,
            paddingBottom: space,
          }}
        >
          <OfflineBanner />
          {data.name ? null : <AddNameCard />}
          <NoticeCard />
          <ToReviewCard />
          {empty ? (
            <EmptyHome />
          ) : (
            <Stagger>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('home.covered')}: ${summary.protectedCount} ${t('home.protected', { count: summary.protectedCount })}, ${t('home.totalValue', { value: formatMoney(summary.totalValue) })}`}
                onPress={() => router.push('/items')}
              >
                <GradientCard className="gap-1">
                  <Text variant="body" tone="on-brand">
                    {t('home.covered')}
                  </Text>
                  <View className="flex-row items-end justify-between gap-3">
                    <View className="flex-1">
                      <View className="flex-row flex-wrap items-baseline gap-x-2">
                        <Text variant="metricXl" tone="on-brand" tabular>
                          {String(summary.protectedCount)}
                        </Text>
                        <Text variant="headline" tone="on-brand">
                          {t('home.protected', { count: summary.protectedCount })}
                        </Text>
                      </View>
                      {summary.totalValue ? (
                        <Text variant="body" tone="on-brand" tabular>
                          {t('home.totalValue', { value: formatMoney(summary.totalValue) })}
                        </Text>
                      ) : null}
                    </View>
                    <Bars />
                  </View>
                </GradientCard>
              </Pressable>

              {/* The cards inside `grow`, never `flex-1`: that starts from no height, and Android squashed them */}
              <View className="flex-row gap-3">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('home.expiringSoon')}: ${summary.expiringSoon}, ${t('home.within30')}`}
                  onPress={() => {
                    useItemFilters.setState((s) => ({
                      filters: { ...s.filters, status: 'expiring' },
                    }));
                    router.push('/items');
                  }}
                  className="flex-1"
                >
                  <Card className="grow gap-1.5">
                    <Text variant="label" tone="ink-600">
                      {t('home.expiringSoon')}
                    </Text>
                    <Text variant="metricL" tabular>
                      {String(summary.expiringSoon)}
                    </Text>
                    <StatusChip status="expiring" label={t('home.within30')} />
                  </Card>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('home.renewalsDue')}: ${renewalsDue}, ${t('home.thisMonth')}`}
                  onPress={() => router.push('/renewals')}
                  className="flex-1"
                >
                  <Card className="grow gap-1.5">
                    <Text variant="label" tone="ink-600">
                      {t('home.renewalsDue')}
                    </Text>
                    <Text variant="metricL" tabular>
                      {String(renewalsDue)}
                    </Text>
                    <Text variant="body" tone="ink-600" className="mt-auto pb-0.5">
                      {t('home.thisMonth')}
                    </Text>
                  </Card>
                </Pressable>
              </View>

              <View className="mt-2 flex-row items-center justify-between">
                <Text accessibilityRole="header" variant="title">
                  {t('home.needsAttention', { count: attention.length })}
                </Text>
                {attention.length > 3 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/calendar', params: { view: 'list' } })}
                    hitSlop={12}
                    className="min-h-11 justify-center"
                  >
                    <Text variant="label" weight="600" tone="brand-700">
                      {`${t('common.seeAll')} ›`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {attention.length ? (
                attention.slice(0, 3).map((e) => (
                  <AttentionCard
                    key={e.key}
                    e={e}
                    // The entry's own row (its key is 'c:' or 'r:' and the id), or its item
                    notSynced={
                      offline && (pending.has(e.key.slice(2)) || pending.has(e.item?.id ?? ''))
                    }
                  />
                ))
              ) : (
                <Text variant="body" tone="ink-600">
                  {t('home.allClear')}
                </Text>
              )}

              <View className="mt-2 flex-row items-center justify-between">
                <Text accessibilityRole="header" variant="title">
                  {t('home.thisWeek')}
                </Text>
                <Text variant="body" tone="ink-600" tabular>
                  {formatDate(today, language)}
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2"
              >
                {week.map((d) => {
                  const count = byDay.get(d)?.length ?? 0;
                  const isToday = d === today;
                  const day = t(`calendar.day.${weekday(d)}`);
                  const tone = isToday ? 'on-brand' : 'ink-900';
                  const cell = (
                    <View className="w-[60px] items-center gap-0.5 py-3">
                      <Text variant="label" tone={isToday ? 'on-brand' : 'ink-600'}>
                        {day}
                      </Text>
                      <Text variant="headline" tone={tone} tabular>
                        {String(Number(d.slice(8)))}
                      </Text>
                      <Text variant="label" tone={isToday ? 'on-brand' : 'ink-600'}>
                        {t('home.due', { count })}
                      </Text>
                    </View>
                  );
                  return (
                    <Pressable
                      key={d}
                      accessibilityRole="button"
                      accessibilityLabel={t('home.weekA11y', {
                        day: `${day} ${Number(d.slice(8))}`,
                        count,
                      })}
                      onPress={() => router.push({ pathname: '/calendar', params: { date: d } })}
                    >
                      {isToday ? (
                        <GradientCard flush>{cell}</GradientCard>
                      ) : (
                        <Card flush>{cell}</Card>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Stagger>
          )}
        </Animated.ScrollView>
      </View>
    </SafeAreaView>
  );
}
