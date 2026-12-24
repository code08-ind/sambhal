// The four steps from a paper bill to a claim, playing by themselves on Welcome, as on the website's
// home page (apps/web/src/components/home/PhoneScenes.tsx). With "remove animations" on, the first
// step stays, and the steps can still be tapped.
import { formatDate, formatMoney } from '@sambhal/shared';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { CoverageBars, GradientCard, Text, useUi } from '@/ui';
import { Bell, Check, FileText, WashingMachine } from '@/ui/icons';

const STAY_MS = 3400;
const HEIGHT = 288;
const BOUGHT = '2026-11-28';
const PRICE = 3299000;
/** The example from the designs: 723 of 730 days left */
const DAYS = 723;
// The demo is a picture on green, the same in every theme
const INK = '#111214';
const SOFT = '#5B5F66';
const GREEN = '#0F6B3A';

export const STEPS = ['scan', 'filled', 'remind', 'claim'] as const;

function Come({ after = 0, children }: { after?: number; children: ReactNode }) {
  const still = useReducedMotion();
  return (
    <Animated.View entering={still ? undefined : FadeInDown.duration(320).delay(after)}>
      {children}
    </Animated.View>
  );
}

function Paper({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 14,
        boxShadow: '0 12px 28px rgba(7, 46, 24, 0.28)',
      }}
    >
      {children}
    </View>
  );
}

function Tick() {
  return (
    <View
      className="h-5 w-5 items-center justify-center rounded-pill"
      style={{ backgroundColor: '#E3F4E9' }}
    >
      <Check size={13} color={GREEN} strokeWidth={3} />
    </View>
  );
}

function Scan() {
  const { t, language } = useUi();
  const still = useReducedMotion();
  const pass = useSharedValue(0);
  useEffect(() => {
    if (!still)
      pass.set(withRepeat(withTiming(1, { duration: 1500, easing: Easing.linear }), -1, true));
  }, [pass, still]);
  const line = useAnimatedStyle(() => ({ top: 8 + pass.get() * 148 }));
  return (
    <View style={{ width: 196, alignSelf: 'center', transform: [{ rotate: '-2deg' }] }}>
      <Paper>
        <Text variant="label" weight="600" style={{ color: INK }} numberOfLines={1}>
          Gupta Electronics
        </Text>
        <Text variant="micro" style={{ color: SOFT }}>
          {formatDate(BOUGHT, language)}
        </Text>
        <View className="my-2.5 gap-2">
          {[88, 64, 76].map((w) => (
            <View
              key={w}
              style={{ width: `${w}%`, height: 6, borderRadius: 3, backgroundColor: '#E2E1DA' }}
            />
          ))}
        </View>
        <Text variant="caption" style={{ color: INK }} numberOfLines={1}>
          {t('welcome.demo.thing')}
        </Text>
        <View className="mt-2.5 flex-row items-center justify-between">
          <Text variant="label" style={{ color: SOFT }}>
            {t('welcome.demo.total')}
          </Text>
          <Text variant="headline" style={{ color: INK }} tabular>
            {formatMoney(PRICE)}
          </Text>
        </View>
      </Paper>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: -10,
            right: -10,
            height: 3,
            borderRadius: 2,
            backgroundColor: '#5CCB7E',
            boxShadow: '0 0 14px #5CCB7E',
          },
          line,
        ]}
      />
    </View>
  );
}

function Filled() {
  const { t, language } = useUi();
  const rows = [
    ['itemForm.name', t('welcome.demo.thing')],
    ['itemForm.store', 'Gupta Electronics'],
    ['itemForm.purchaseDate', formatDate(BOUGHT, language)],
    ['itemForm.price', formatMoney(PRICE)],
  ] as const;
  return (
    <Paper>
      {rows.map(([key, value], i) => (
        <Come key={key} after={150 + i * 260}>
          <View
            className="flex-row items-center justify-between gap-3 py-1.5"
            style={i ? { borderTopWidth: 1, borderTopColor: '#EDEDEA' } : null}
          >
            <View className="flex-1">
              <Text variant="micro" style={{ color: SOFT }} numberOfLines={1}>
                {t(key)}
              </Text>
              <Text variant="label" weight="600" style={{ color: INK }} numberOfLines={1}>
                {value}
              </Text>
            </View>
            <Tick />
          </View>
        </Come>
      ))}
    </Paper>
  );
}

function Remind() {
  const { t } = useUi();
  return (
    <View className="gap-3">
      <Come>
        <Paper>
          <View className="flex-row items-center gap-3">
            <WashingMachine size={26} color={GREEN} strokeWidth={1.6} />
            <View className="flex-1">
              <Text variant="label" weight="600" style={{ color: INK }} numberOfLines={1}>
                {t('welcome.demo.thing')}
              </Text>
              <Text variant="caption" style={{ color: SOFT }} tabular>
                {t('status.daysLeft', { count: DAYS })}
              </Text>
            </View>
            <CoverageBars share={DAYS / 730} status="covered" size="mini" accessibilityLabel="" />
          </View>
        </Paper>
      </Come>
      <Come after={700}>
        <Paper>
          <View className="flex-row items-center gap-3">
            <View
              className="h-9 w-9 items-center justify-center rounded-pill"
              style={{ backgroundColor: '#FFF1DC' }}
            >
              <Bell size={18} color="#8A5200" />
            </View>
            <Text variant="label" weight="600" className="flex-1" style={{ color: INK }}>
              {t('onboarding.notifyExampleWarranty')}
            </Text>
          </View>
        </Paper>
      </Come>
    </View>
  );
}

function Claim() {
  const { t } = useUi();
  return (
    <Paper>
      <View className="flex-row items-center gap-3 pb-2">
        <View
          className="h-9 w-9 items-center justify-center rounded-pill"
          style={{ backgroundColor: '#E3F4E9' }}
        >
          <FileText size={18} color={GREEN} />
        </View>
        <Text variant="headline" className="flex-1" style={{ color: INK }} numberOfLines={1}>
          {t('claim.kitReady')}
        </Text>
      </View>
      {(['bill', 'serial', 'dates'] as const).map((k, i) => (
        <Come key={k} after={250 + i * 300}>
          <View className="flex-row items-center gap-2 py-1.5">
            <Tick />
            <Text variant="label" className="flex-1" style={{ color: INK }} numberOfLines={1}>
              {t(`welcome.demo.${k}`)}
            </Text>
          </View>
        </Come>
      ))}
    </Paper>
  );
}

const scenes = { scan: Scan, filled: Filled, remind: Remind, claim: Claim };

export function Demo() {
  const { t } = useUi();
  const { fontScale } = useWindowDimensions();
  const still = useReducedMotion();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing || still) return;
    const timer = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STAY_MS);
    return () => clearTimeout(timer);
  }, [playing, step, still]);
  const now = STEPS[step]!;
  const Scene = scenes[now];
  return (
    <View className="gap-3">
      <GradientCard flush className="rounded-xl">
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('welcome.illustration')}
          style={{ height: HEIGHT * Math.max(1, fontScale) }}
        >
          <Animated.View
            key={now}
            entering={still ? undefined : FadeIn.duration(260)}
            exiting={still ? undefined : FadeOut.duration(160)}
            importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', inset: 0, justifyContent: 'center', padding: 20 }}
          >
            <Scene />
          </Animated.View>
        </View>
      </GradientCard>
      <View className="flex-row gap-1.5">
        {STEPS.map((s, i) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: i === step }}
            accessibilityLabel={t(`welcome.step.${s}`)}
            onPress={() => {
              setStep(i);
              setPlaying(false); // they chose this one: it stays
            }}
            className="min-h-11 flex-1 justify-center"
          >
            <View className={`h-1.5 rounded-pill ${i === step ? 'bg-brand-600' : 'bg-line'}`} />
          </Pressable>
        ))}
      </View>
      <View className="min-h-12">
        <Text variant="headline" accessibilityLiveRegion={playing ? 'none' : 'polite'}>
          {t(`welcome.step.${now}`)}
        </Text>
        <Text variant="body" tone="ink-600">
          {t(`welcome.stepBody.${now}`)}
        </Text>
      </View>
    </View>
  );
}
