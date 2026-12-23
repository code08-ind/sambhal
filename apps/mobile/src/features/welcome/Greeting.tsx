// The logo and tagline after logging in, over Home while the account's things come in: without it Home
// would say "0 things" first. Not each time the app is opened, only on the way in.
import { brandGradient } from '@sambhal/tokens';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useReducedMotion,
  ZoomIn,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { create } from 'zustand';
import { useSyncStatus } from '@/sync/status';
import { Text, useUi } from '@/ui';
import { BillMark } from '@/ui/Loader';

/** Long enough to read, even when everything is here at once */
export const AT_LEAST_MS = 2000;
/** Nobody waits longer than this, on a slow network or none: the rest comes in on Home */
export const AT_MOST_MS = 3000;

const useGreeting = create<{ since: number | null }>(() => ({ since: null }));

export function showGreeting(): void {
  useGreeting.setState({ since: Date.now() });
}

/** Once, beside the screens */
export function GreetingHost() {
  const since = useGreeting((s) => s.since);
  return since === null ? null : <Greeting key={since} since={since} />;
}

function Greeting({ since }: { since: number }) {
  const { t } = useUi();
  const still = useReducedMotion();
  const synced = useSyncStatus((s) => !!s.lastSyncedAt && Date.parse(s.lastSyncedAt) >= since);

  useEffect(() => {
    const left = since + (synced ? AT_LEAST_MS : AT_MOST_MS) - Date.now();
    const id = setTimeout(() => useGreeting.setState({ since: null }), Math.max(0, left));
    return () => clearTimeout(id);
  }, [since, synced]);

  return (
    <Animated.View
      exiting={still ? undefined : FadeOut.duration(260)}
      style={[StyleSheet.absoluteFill, { zIndex: 10, backgroundColor: brandGradient.end }]}
      accessibilityViewIsModal
    >
      <StatusBar style="light" />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="greeting" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={brandGradient.start} />
              <Stop offset="1" stopColor={brandGradient.end} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#greeting)" />
        </Svg>
      </View>
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${t('app.name')}. ${t('app.tagline')}`}
        className="flex-1 items-center justify-center px-8"
      >
        <Animated.View
          entering={still ? undefined : ZoomIn.duration(420).easing(Easing.out(Easing.cubic))}
        >
          <View className="h-24 w-24 items-center justify-center rounded-lg bg-white">
            <BillMark size={46} onLight />
          </View>
        </Animated.View>
        <Animated.View entering={still ? undefined : FadeIn.duration(320).delay(200)}>
          <Text variant="display" tone="on-brand" className="mt-6 text-center">
            {t('app.name')}
          </Text>
        </Animated.View>
        <Animated.View entering={still ? undefined : FadeInDown.duration(320).delay(380)}>
          <Text variant="bodyL" tone="on-brand" className="mt-2 text-center">
            {t('app.tagline')}
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}
