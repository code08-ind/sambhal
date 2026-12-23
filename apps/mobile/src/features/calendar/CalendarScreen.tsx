// Calendar (Designs/Calendar, Calendar - List view; FR-ORG-3): a month with a status dot on each
// day that has a warranty end or a renewal, the chosen day's list, and a list of what's ahead.
import { addMonths, formatDate, monthGrid } from '@sambhal/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { createElement, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { useAddSheet } from '@/features/capture/actions';
import {
  agenda,
  type AgendaEntry,
  countByDay,
  dayUrgency,
  type Urgency,
} from '@/features/home/agenda';
import { entryIcon } from '@/features/home/entryText';
import { weekday } from '@/features/home/HomeScreen';
import { monthHeading, renewalSubtitle } from '@/features/renewals/look';
import { useTheme } from '@/theme/ThemeProvider';
import {
  PressCard,
  IconButton,
  SegmentedControl,
  Text,
  useLarge,
  ShrinkHeader,
  useShrinkHeader,
  useTabBarSpace,
  useUi,
} from '@/ui';
import { ChevronLeft, ChevronRight, Plus, Search } from '@/ui/icons';

const dot: Record<Urgency, string> = {
  urgent: 'bg-expired-dot',
  past: 'bg-expired-dot',
  soon: 'bg-expiring-dot',
  later: 'bg-covered-dot',
};
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export { monthGrid };

function EntryRow({ e, today }: { e: AgendaEntry; today: string }) {
  const { t, language } = useUi();
  const large = useLarge();
  const { palette } = useTheme();
  const title = e.renewal
    ? t('calendar.renewal', { title: e.renewal.title })
    : e.kind === 'return'
      ? t('calendar.returnCloses')
      : t('calendar.warrantyEnds', { name: e.item?.name ?? '' });
  const sub = e.renewal
    ? renewalSubtitle(e.renewal, t)
    : e.kind === 'return'
      ? (e.item?.name ?? '')
      : [e.item?.store_name, e.daysLeft > 0 ? t('calendar.daysLeft', { count: e.daysLeft }) : null]
          .filter(Boolean)
          .join(' · ');
  const isToday = e.date === today;
  const pill = isToday
    ? t('calendar.today')
    : formatDate(e.date, language).split(' ').slice(0, 2).join(' ');
  const tint = e.renewal
    ? null
    : e.urgency === 'urgent' || e.urgency === 'past'
      ? 'expired'
      : e.urgency === 'soon'
        ? 'expiring'
        : 'covered';
  const pillClass = isToday
    ? 'bg-expired-50'
    : e.renewal
      ? 'bg-primary'
      : tint === 'expiring'
        ? 'bg-expiring-50'
        : tint === 'expired'
          ? 'bg-expired-50'
          : 'bg-covered-50';
  const pillTone = isToday
    ? 'expired-700'
    : e.renewal
      ? 'on-primary'
      : tint === 'expiring'
        ? 'expiring-700'
        : tint === 'expired'
          ? 'expired-700'
          : 'covered-600';
  const iconBg =
    tint === 'expired'
      ? 'bg-expired-50'
      : tint === 'expiring'
        ? 'bg-expiring-50'
        : tint === 'covered'
          ? 'bg-covered-50'
          : 'bg-surface-2';
  const when = (
    <View className={`rounded-pill px-2.5 py-1 ${pillClass}`}>
      <Text variant="label" weight="600" tone={pillTone} tabular>
        {pill}
      </Text>
    </View>
  );
  return (
    <PressCard
      accessibilityRole="button"
      accessibilityLabel={[title, sub, formatDate(e.date, language)].filter(Boolean).join(', ')}
      onPress={() => router.push(e.url as never)}
      className="flex-row items-center gap-3 rounded-lg bg-surface p-4"
    >
      <View className={`h-11 w-11 items-center justify-center rounded-pill ${iconBg}`}>
        {createElement(entryIcon(e), { size: 24, color: palette.ink900, strokeWidth: 1.75 })}
      </View>
      <View className="flex-1 gap-1">
        <Text variant="headline" numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text variant="body" tone="ink-600" numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
        {large ? <View className="mt-1 flex-row">{when}</View> : null}
      </View>
      {large ? null : when}
    </PressCard>
  );
}

/** The month's squares in weeks of seven, the last one filled up with empty squares */
export const weeksOf = <T,>(days: readonly (T | null)[]): (T | null)[][] =>
  Array.from({ length: Math.ceil(days.length / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => days[w * 7 + i] ?? null),
  );

export function CalendarScreen() {
  const space = useTabBarSpace();
  const shrink = useShrinkHeader();
  const { t, language } = useUi();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const params = useLocalSearchParams<{ view?: string; date?: string }>();
  const [view, setView] = useState<'month' | 'list'>(params.view === 'list' ? 'list' : 'month');
  const [selected, setSelected] = useState(params.date ?? today);
  const [month, setMonth] = useState((params.date ?? today).slice(0, 7));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const entries = useMemo(() => agenda(db, today), [today, version]);
  const byDay = useMemo(() => countByDay(entries), [entries]);
  const dayList = byDay.get(selected) ?? [];
  const ahead = entries.filter((e) => e.date >= today);
  // The list under the month follows it: today, or the first day with something due, or the 1st
  const showMonth = (m: string) => {
    setMonth(m);
    setSelected(
      m === today.slice(0, 7)
        ? today
        : (entries.find((e) => e.date.startsWith(m))?.date ?? `${m}-01`),
    );
  };
  const listGroups = [...countByDay(ahead)];

  const header = (
    <ShrinkHeader
      header={shrink}
      title={
        <Text accessibilityRole="header" variant="display">
          {t('calendar.title')}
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
            icon={Plus}
            label={t('tabs.add')}
            onPress={() => useAddSheet.getState().show()}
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
          <SegmentedControl<'month' | 'list'>
            label={t('calendar.view')}
            layout="fill"
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: t('calendar.month') },
              { value: 'list', label: t('calendar.list') },
            ]}
          />

          {view === 'month' ? (
            <>
              <View className="gap-3 rounded-lg bg-surface p-4">
                <View className="flex-row items-center gap-2">
                  <Text variant="headline" accessibilityRole="header" className="flex-1">
                    {monthHeading(month, language)}
                  </Text>
                  <IconButton
                    icon={ChevronLeft}
                    label={t('calendar.prev')}
                    onPress={() => showMonth(addMonths(`${month}-01`, -1).slice(0, 7))}
                  />
                  {month !== today.slice(0, 7) ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => showMonth(today.slice(0, 7))}
                      className="min-h-11 justify-center rounded-pill bg-surface-2 px-3"
                    >
                      <Text variant="label" weight="600">
                        {t('calendar.thisMonth')}
                      </Text>
                    </Pressable>
                  ) : null}
                  <IconButton
                    icon={ChevronRight}
                    label={t('calendar.next')}
                    onPress={() => showMonth(addMonths(`${month}-01`, 1).slice(0, 7))}
                  />
                </View>
                <View className="flex-row">
                  {WEEK.map((d) => (
                    <Text
                      key={d}
                      variant="label"
                      tone="ink-600"
                      className="flex-1 text-center"
                      accessibilityElementsHidden
                    >
                      {t(`calendar.week.${d}`)}
                    </Text>
                  ))}
                </View>
                {/* A row for each week: seven sevenths of the width can round up to more than all of it */}
                {weeksOf(monthGrid(month)).map((week, w) => (
                  <View key={w} className="flex-row">
                    {week.map((d, i) => {
                      if (!d) return <View key={`pad-${i}`} className="h-12 flex-1" />;
                      const list = byDay.get(d) ?? [];
                      const u = dayUrgency(list);
                      const isToday = d === today;
                      const isSel = d === selected;
                      return (
                        <Pressable
                          key={d}
                          accessibilityRole="button"
                          accessibilityLabel={t('calendar.dayA11y', {
                            date: formatDate(d, language),
                            count: list.length,
                          })}
                          accessibilityState={{ selected: isSel }}
                          onPress={() => setSelected(d)}
                          className="h-12 flex-1 items-center justify-center gap-0.5"
                        >
                          <View
                            // Drawn afresh when it changes: Android kept square corners on a new colour
                            key={isSel ? 'selected' : isToday ? 'today' : 'plain'}
                            className={`h-9 w-9 items-center justify-center rounded-pill ${isSel ? 'bg-primary' : isToday ? 'bg-covered-dot' : ''}`}
                          >
                            <Text
                              variant="body"
                              tone={isSel || isToday ? 'on-primary' : 'ink-900'}
                              tabular
                            >
                              {String(Number(d.slice(8)))}
                            </Text>
                          </View>
                          <View className={`h-1.5 w-1.5 rounded-pill ${u ? dot[u] : ''}`} />
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
              <View className="flex-row items-center justify-between">
                <Text accessibilityRole="header" variant="title">
                  {t('calendar.dueOn', {
                    date: formatDate(selected, language).split(' ').slice(0, 2).join(' '),
                  })}
                </Text>
                <Text variant="body" tone="ink-600">
                  {t('calendar.count', { count: dayList.length })}
                </Text>
              </View>
              {dayList.length ? (
                dayList.map((e) => <EntryRow key={e.key} e={e} today={today} />)
              ) : (
                <Text variant="body" tone="ink-600">
                  {t('calendar.nothingOn', { date: formatDate(selected, language) })}
                </Text>
              )}
            </>
          ) : listGroups.length ? (
            listGroups.map(([date, list]) => {
              const day = `${t(`calendar.day.${weekday(date)}`)} ${formatDate(date, language)
                .split(' ')
                .slice(0, date.slice(0, 4) === today.slice(0, 4) ? 2 : 3)
                .join(' ')}`;
              return (
                <View key={date} className="gap-3">
                  <Text accessibilityRole="header" variant="headline" className="mt-2">
                    {date === today ? t('calendar.todayPrefix', { date: day }) : day}
                  </Text>
                  {list.map((e) => (
                    <EntryRow key={e.key} e={e} today={today} />
                  ))}
                </View>
              );
            })
          ) : (
            <Text variant="body" tone="ink-600" className="mt-6 text-center">
              {t('calendar.empty')}
            </Text>
          )}
        </Animated.ScrollView>
      </View>
    </SafeAreaView>
  );
}
