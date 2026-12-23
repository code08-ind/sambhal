// Renewals (Designs/Renewals; FR-REN-1): Upcoming, All and Done, grouped by due month, with
// "Later" beyond the next six months. Empty: suggestions from What do you own.
import { goBack } from '@/lib/nav';
import { formatDate, ownedTypeInfo, type RenewalKind } from '@sambhal/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { db } from '@/db/client';
import { useFamily } from '@/features/family/useFamily';
import {
  Button,
  Chip,
  IconButton,
  SegmentedControl,
  type SwipeAction,
  SwipeRow,
  Text,
  toast,
  useUi,
} from '@/ui';
import { ArrowLeft, CalendarPlus, Check, Pencil, Plus, Search } from '@/ui/icons';
import { monthHeading } from './look';
import {
  groupRenewals,
  isFinished,
  markRenewed,
  type RenewalNow,
  type RenewalTab,
  renewalsForTab,
  undoRenewed,
} from './model';
import { RenewalCard } from './RenewalCard';
import { useRenewals } from './useRenewals';

const openRenewal = (id: string) => router.push({ pathname: '/renewals/[id]', params: { id } });
const addRenewal = (kind?: RenewalKind) =>
  router.push({ pathname: '/renewals/new', params: kind ? { kind } : {} });

/** Renewal kinds worth suggesting from what the user said they own (FR-AUTH-4) */
export function suggestedKinds(owned: readonly (keyof typeof ownedTypeInfo)[]): RenewalKind[] {
  const out = new Set<RenewalKind>();
  for (const o of owned) for (const k of ownedTypeInfo[o].renewals) out.add(k);
  return [...out];
}

function Empty() {
  const { t } = useUi();
  const { palette } = useTheme();
  const owned = usePrefs((s) => s.ownedTypes);
  const kinds = suggestedKinds(owned);
  return (
    <View className="items-center gap-4 px-4 pt-12">
      <View className="h-32 w-32 items-center justify-center rounded-xl bg-surface">
        <CalendarPlus size={52} color={palette.ink400} strokeWidth={1.5} />
      </View>
      <Text variant="headline" className="text-center">
        {t('renewals.emptyTitle')}
      </Text>
      <Text variant="body" tone="ink-600" className="text-center">
        {t('renewals.emptyBody')}
      </Text>
      {kinds.length ? (
        <View className="w-full gap-3">
          <Text variant="label" tone="ink-600" className="text-center">
            {t('renewals.suggested')}
          </Text>
          <View className="flex-row flex-wrap justify-center gap-2">
            {kinds.map((k) => (
              <Chip
                key={k}
                label={t(`renewalTitle.${k}`)}
                selected={false}
                onPress={() => addRenewal(k)}
              />
            ))}
          </View>
        </View>
      ) : null}
      <View className="items-center">
        <Button label={t('renewals.add')} onPress={() => addRenewal()} />
      </View>
    </View>
  );
}

export function RenewalsScreen() {
  const { t, language } = useUi();
  const { renewals, today } = useRenewals();
  const { canEdit } = useFamily();
  const [tab, setTab] = useState<RenewalTab>('upcoming');
  const quick = (r: RenewalNow): SwipeAction[] => [
    {
      icon: Pencil,
      label: t('common.edit'),
      onPress: () => router.push({ pathname: '/renewals/[id]/edit', params: { id: r.id } }),
    },
    ...(isFinished(r)
      ? []
      : [
          {
            icon: Check,
            label: t('remind.markRenewed'),
            main: true,
            onPress: () => {
              const next = markRenewed(db, r, today, r.amount_paise);
              toast({
                message: next
                  ? t('renewal.renewedNext', { date: formatDate(next, language) })
                  : t('renewal.renewedDone'),
                action: {
                  label: t('renewal.undo'),
                  onPress: () => undoRenewed(db, r.id, r.amount_paise),
                },
              });
            },
          },
        ]),
  ];
  const shown = renewalsForTab(renewals, tab);
  const groups = tab === 'done' ? [{ key: 'done', renewals: shown }] : groupRenewals(shown, today);

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="px-4 pb-12">
        <View className="flex-row items-center justify-between pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <View className="flex-row gap-2">
            <IconButton
              icon={Search}
              label={t('home.search')}
              onPress={() => router.push('/search')}
            />
            <IconButton
              icon={Plus}
              label={t('renewals.add')}
              onPress={() => addRenewal()}
              variant="primary"
            />
          </View>
        </View>
        <Text accessibilityRole="header" variant="display" className="mb-4 mt-5">
          {t('renewals.title')}
        </Text>

        {!renewals.length ? (
          <Empty />
        ) : (
          <>
            <SegmentedControl<RenewalTab>
              label={t('renewals.tabs')}
              layout="fill"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'upcoming', label: t('renewals.upcoming') },
                { value: 'all', label: t('renewals.all') },
                { value: 'done', label: t('renewals.done') },
              ]}
            />
            {tab === 'done' && !shown.length ? (
              <Text variant="body" tone="ink-600" className="mt-8 text-center">
                {t('renewals.doneEmpty')}
              </Text>
            ) : null}
            {groups.map((g) =>
              g.renewals.length ? (
                <View key={g.key}>
                  {g.key !== 'done' ? (
                    <Text accessibilityRole="header" variant="headline" className="mb-3 mt-6">
                      {g.key === 'later' ? t('renewals.later') : monthHeading(g.key, language)}
                    </Text>
                  ) : (
                    <View className="h-6" />
                  )}
                  <View className="gap-3">
                    {g.renewals.map((r) => (
                      <SwipeRow
                        key={r.id}
                        actions={r.locked || !canEdit(r.vault_id) ? [] : quick(r)}
                      >
                        <RenewalCard
                          r={r}
                          today={today}
                          doneView={tab === 'done'}
                          onPress={() => openRenewal(r.id)}
                        />
                      </SwipeRow>
                    ))}
                  </View>
                </View>
              ) : null,
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
