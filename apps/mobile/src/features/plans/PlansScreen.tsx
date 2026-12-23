// Paywall (Designs/Paywall; Design Doc 6.9)
import { FREE_ITEM_LIMIT, formatMoney } from '@sambhal/shared';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { goBack } from '@/lib/nav';
import { track } from '@/lib/track';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, GradientCard, SegmentedControl, Stagger, Text, toast, useUi } from '@/ui';
import { Check, Info, Star, X } from '@/ui/icons';
import { PAYMENT_OPEN, type Period, type Plan, plans, prices, saving } from './prices';

const has: Record<Plan, string[]> = {
  free: ['backup10', 'reminders', 'claims'],
  plus: ['unlimited', 'ai', 'voice', 'letters', 'claims'],
  family: ['allPlus', 'six', 'storage20'],
};

function PlanCard({
  plan,
  period,
  on,
  onPress,
}: {
  plan: Plan;
  period: Period;
  on: boolean;
  onPress: () => void;
}) {
  const { t, simple } = useUi();
  const { palette } = useTheme();
  const paise = prices[plan][period];
  const price = paise
    ? t(period === 'yearly' ? 'plans.perYear' : 'plans.perMonth', { price: formatMoney(paise) })
    : formatMoney(0);
  const line = t(`plans.${plan}Line`, { count: FREE_ITEM_LIMIT });
  const less = period === 'yearly' ? saving(plan) : 0;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={[t(`plans.${plan}`), price, line].join(', ')}
      onPress={onPress}
      className={`gap-1 rounded-lg border-2 bg-surface p-4 ${on ? 'border-ink-900' : 'border-transparent'} active:opacity-90`}
    >
      <View className={simple ? 'gap-1' : 'flex-row items-center justify-between gap-2'}>
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="title">{t(`plans.${plan}`)}</Text>
          {plan === 'plus' ? (
            <View className="flex-row items-center gap-1 rounded-pill bg-expiring-50 px-2 py-0.5">
              <Star size={12} color={palette.expiring700} fill={palette.expiring700} />
              <Text variant="caption" weight="600" tone="expiring-700">
                {t('plans.popular')}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="title" tabular>
          {price}
        </Text>
      </View>
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="body" tone="ink-600" className="flex-1">
          {line}
        </Text>
        {less ? (
          <View className="rounded-pill bg-covered-50 px-2 py-0.5">
            <Text variant="caption" weight="600" tone="covered-600">
              {t('plans.save', { percent: less })}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

export function PlansScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<Period>('yearly');
  const [plan, setPlan] = useState<Plan>('plus');
  // What was offered first, once per visit
  useEffect(() => track('paywall_viewed', { plan: 'plus', period: 'yearly' }), []);
  return (
    <SafeAreaView edges={['bottom']} className="flex-1">
      <ScrollView contentContainerClassName="pb-6">
        <GradientCard flush className="rounded-t-none">
          <View className="gap-1 px-4 pb-6" style={{ paddingTop: insets.top + 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={() => goBack()}
              className="h-11 w-11 items-center justify-center self-end rounded-pill bg-white/20"
            >
              <X size={22} color="#FFFFFF" />
            </Pressable>
            <Text accessibilityRole="header" variant="display" tone="on-brand">
              {t('plans.title')}
            </Text>
            <Text variant="body" tone="on-brand">
              {t('plans.sub')}
            </Text>
          </View>
        </GradientCard>
        <View className="gap-3 px-4 pt-4">
          <Stagger>
            <SegmentedControl<Period>
              label={t('plans.period')}
              layout="fill"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'monthly', label: t('plans.monthly') },
                { value: 'yearly', label: t('plans.yearly') },
              ]}
            />
            <View className="gap-3" accessibilityRole="radiogroup">
              {plans.map((p) => (
                <PlanCard
                  key={p}
                  plan={p}
                  period={period}
                  on={plan === p}
                  onPress={() => setPlan(p)}
                />
              ))}
            </View>
            <Card className="gap-3">
              {has[plan].map((k) => (
                <View key={k} className="flex-row items-center gap-3">
                  <View className="h-6 w-6 items-center justify-center rounded-pill bg-covered-50">
                    <Check size={14} color={palette.covered600} strokeWidth={2.5} />
                  </View>
                  <Text variant="body" className="flex-1">
                    {t(`plans.has.${k}`, { count: FREE_ITEM_LIMIT })}
                  </Text>
                </View>
              ))}
            </Card>
            {PAYMENT_OPEN ? null : (
              <View className="flex-row items-start gap-3 rounded-lg bg-expiring-50 p-4">
                <Info size={20} color={palette.expiring700} />
                <View className="flex-1 gap-0.5">
                  <Text variant="body" weight="600" tone="expiring-700">
                    {t('plans.soonTitle')}
                  </Text>
                  <Text variant="label" tone="expiring-700">
                    {t('plans.soon')}
                  </Text>
                </View>
              </View>
            )}
            <Button
              label={t(plan === 'free' ? 'plans.onFree' : 'plans.continue')}
              block
              disabled={plan === 'free'}
              onPress={() => toast({ message: `${t('plans.soonTitle')}. ${t('plans.soon')}` })}
            />
          </Stagger>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
