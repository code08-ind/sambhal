// Insights (Designs/Insights; FR-ORG-4): spending by category, year and store, and what is covered.
// One colour for amounts: the labels say which is which. Each status has its own named bar, because
// amber and red side by side look the same to many colour-blind people.
import { formatMoney, insights } from '@sambhal/shared';
import { type ReactNode, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDataVersion, useToday } from '@/data/changes';
import { db } from '@/db/client';
import { listItems } from '@/features/items/model';
import { goBack } from '@/lib/nav';
import { Card, IconButton, SegmentedControl, Text, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';

const percent = (share: number) => Math.round(share * 100);

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <Card className="gap-4">
      <Text accessibilityRole="header" variant="headline">
        {title}
      </Text>
      {children}
      {note ? (
        <Text variant="body" tone="ink-600" className="border-t border-line pt-3">
          {note}
        </Text>
      ) : null}
    </Card>
  );
}

/** A named amount, with a bar drawn to scale when there is one */
function Row({
  label,
  value,
  fill,
  color = 'bg-brand-600',
  muted,
}: {
  label: string;
  value: string;
  /** 0 to 1 of the full width */
  fill?: number;
  color?: string;
  muted?: boolean;
}) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} className="gap-2">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text variant="body" tone={muted ? 'ink-600' : 'ink-900'} className="flex-1">
          {label}
        </Text>
        <Text variant="body" weight="600" tone={muted ? 'ink-600' : 'ink-900'} tabular>
          {value}
        </Text>
      </View>
      {fill === undefined ? null : (
        <View className="h-2.5 overflow-hidden rounded-[4px] bg-surface-2">
          <View
            className={`h-2.5 rounded-r-[4px] ${color}`}
            // Anything above zero can be seen
            style={{ width: `${fill > 0 ? Math.max(fill * 100, 1.5) : 0}%` }}
          />
        </View>
      )}
    </View>
  );
}

const CHART_HEIGHT = 120;

/** One bar in parts, and under it what each colour is (Designs/Insights) */
function Shares({ of, parts }: { of: number; parts: (readonly [string, number, string])[] }) {
  return (
    <View className="gap-3">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="h-3 flex-row gap-0.5 overflow-hidden rounded-pill"
      >
        {parts
          .filter(([, n]) => n)
          .map(([label, n, color]) => (
            <View key={label} className={color} style={{ flex: n / of }} />
          ))}
      </View>
      {parts.map(([label, n, color]) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${label}, ${n}`}
          className="flex-row items-center gap-2"
        >
          <View className={`h-2.5 w-2.5 rounded-pill ${color}`} />
          <Text variant="body" className="flex-1">
            {label}
          </Text>
          <Text variant="body" weight="600" tabular>
            {String(n)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function InsightsScreen() {
  const { t } = useUi();
  const today = useToday();
  const version = useDataVersion((s) => s.version);
  const [period, setPeriod] = useState<'year' | 'all'>('all');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const items = useMemo(() => listItems(db, today), [today, version]);
  const r = useMemo(() => insights(items, today, period), [items, today, period]);

  const topCategory = r.byCategory[0];
  const topStore = r.topStores[0];
  const peak = r.byYear.reduce<(typeof r.byYear)[number] | null>(
    (best, y) => (!best || y.paise > best.paise ? y : best),
    null,
  );
  const { covered, expiring, expired, none } = r.coverage;
  const owned = covered + expiring + expired + none;
  const yearNote = [
    // Not when a year before the chart may have been the biggest
    peak && r.byYear.length > 1 && r.earlier <= peak.paise
      ? t('insights.yearLine', { year: peak.key, amount: formatMoney(peak.paise) })
      : null,
    r.earlier ? t('insights.earlier', { year: r.firstYear, amount: formatMoney(r.earlier) }) : null,
    r.undated ? t('insights.undated', { amount: formatMoney(r.undated) }) : null,
  ].filter(Boolean);

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-12">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1">
            {t('insights.title')}
          </Text>
        </View>
        <SegmentedControl<'year' | 'all'>
          label={t('insights.period')}
          layout="fill"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'year', label: t('insights.thisYear') },
            { value: 'all', label: t('insights.allTime') },
          ]}
        />

        {r.total ? (
          <Card className="gap-1">
            <Text variant="label" tone="ink-600">
              {t('insights.total')}
            </Text>
            {/* ₹10,00,00,000 and up need a smaller size on narrow phones */}
            <Text
              variant={formatMoney(r.total).length > 12 ? 'title' : 'metricL'}
              tabular
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatMoney(r.total)}
            </Text>
            <Text variant="body" tone="ink-600">
              {t('insights.onThings', { count: r.count })}
            </Text>
            {r.includesInactive ? (
              <Text variant="caption" tone="ink-600">
                {t('insights.inactive')}
              </Text>
            ) : null}
            {r.unpriced ? (
              <Text variant="caption" tone="ink-600">
                {t('insights.unpriced', { count: r.unpriced })}
              </Text>
            ) : null}
          </Card>
        ) : (
          <Card className="gap-2">
            <Text variant="title">{t('insights.nothing')}</Text>
            <Text variant="body" tone="ink-600">
              {t(period === 'year' ? 'insights.nothingYear' : 'insights.nothingBody')}
            </Text>
          </Card>
        )}

        {topCategory ? (
          <Section
            title={t('insights.byCategory')}
            note={
              r.byCategory.length > 1
                ? t('insights.categoryLine', {
                    category: t(`items.category.${topCategory.key}`),
                    percent: percent(topCategory.share),
                  })
                : null
            }
          >
            {r.byCategory.map((c) => (
              <Row
                key={c.key}
                label={t(`items.category.${c.key}`)}
                value={formatMoney(c.paise)}
                fill={c.paise / topCategory.paise}
              />
            ))}
          </Section>
        ) : null}

        {period === 'all' && (peak || yearNote.length) ? (
          <Section title={t('insights.byYear')} note={yearNote.join('\n') || null}>
            {peak ? (
              <View className="flex-row items-end gap-2">
                {r.byYear.map((y) => (
                  <View
                    key={y.key}
                    accessible
                    accessibilityLabel={`${y.key}, ${formatMoney(y.paise)}`}
                    className="flex-1 items-center gap-1"
                  >
                    <Text variant="micro" tabular numberOfLines={1} adjustsFontSizeToFit>
                      {formatMoney(Math.round(y.paise / 100) * 100)}
                    </Text>
                    <View
                      className="w-6 rounded-t-[4px] bg-brand-600"
                      style={{
                        height: y.paise ? Math.max((y.paise / peak.paise) * CHART_HEIGHT, 2) : 0,
                      }}
                    />
                    <View className="h-px w-full bg-line" />
                    <Text variant="label" tone="ink-600" tabular>
                      {String(y.key)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Section>
        ) : null}

        {topStore ? (
          <Section
            title={t('insights.topStores')}
            note={
              r.topStores.length > 1
                ? t('insights.storeLine', {
                    store: topStore.key,
                    percent: percent(topStore.share),
                  })
                : null
            }
          >
            {r.topStores.map((s) => (
              <Row key={s.key} label={s.key} value={formatMoney(s.paise)} />
            ))}
            {r.otherStores ? (
              <Row label={t('insights.others')} value={formatMoney(r.otherStores)} muted />
            ) : null}
            {r.noStore ? (
              <Row label={t('insights.noStore')} value={formatMoney(r.noStore)} muted />
            ) : null}
          </Section>
        ) : null}

        {owned ? (
          <Section
            title={t('insights.coverage')}
            note={t('insights.coverageLine', { covered: covered + expiring, count: owned })}
          >
            <Shares
              of={owned}
              parts={[
                [t('status.covered'), covered, 'bg-covered-dot'],
                [t('status.expiring'), expiring, 'bg-expiring-dot'],
                [t('status.expired'), expired, 'bg-expired-dot'],
                [t('insights.noWarranty'), none, 'bg-line-strong'],
              ]}
            />
          </Section>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
