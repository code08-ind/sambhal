// The logo and tagline after logging in, over Home while the account's things come in: without it Home
// would say "0 things" first. Shorter each time the app is started, before the lock or Home.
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
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { useSyncStatus } from '@/sync/status';
import { Text, useUi } from '@/ui';
import { BillMark } from '@/ui/Loader';

/** Long enough to read, even when everything is here at once */
export const AT_LEAST_MS = 2000;
/** Nobody waits longer than this, on a slow network or none: the rest comes in on Home */
export const AT_MOST_MS = 3000;

/** When the app is started: the logo and tagline have come in and can be read */
export const START_MS = 1500;

/** `starting`: the app was just started, and the lock waits for it to end */
export const useGreeting = create<{ since: number | null; starting: boolean }>(() => ({
  since: null,
  starting: false,
}));
const end = () => useGreeting.setState({ since: null, starting: false });

/** Call once, before the first screen: somebody who is signed in sees the logo first */
export function greetAtStart(): void {
  const { accountId, setupDone } = usePrefs.getState();
  if (accountId && setupDone) useGreeting.setState({ since: Date.now(), starting: true });
}

export function showGreeting(): void {
  useGreeting.setState({ since: Date.now(), starting: false });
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

  const starting = useGreeting((s) => s.starting);
  // The login ended while the app was closed: Welcome has the logo itself
  const out = useSession((s) => s.ready && s.session === null);

  useEffect(() => {
    if (starting) {
      if (out) return end();
      const id = setTimeout(end, START_MS);
      return () => clearTimeout(id);
    }
    const left = since + (synced ? AT_LEAST_MS : AT_MOST_MS) - Date.now();
    const id = setTimeout(end, Math.max(0, left));
    return () => clearTimeout(id);
  }, [since, synced, starting, out]);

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
