// The app's movement (06_DESIGN_DOC.md section 4.5). Everything stands still when the phone's
// "remove animations" is on.
import { useTheme } from '@/theme/ThemeProvider';
import {
  Children,
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  Animated as NativeAnimated,
  Easing as NativeEasing,
  Platform,
  Pressable,
  type PressableProps,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

const STEP_MS = 45;
/** After this many, the rest come in together: nobody should wait for a list */
const LAST_STEP = 7;

/** Comes in from slightly below. `order`: its place on the screen, so parts follow one another. */
export function Rise({ order = 0, children }: { order?: number; children: ReactNode }) {
  const still = useReducedMotion();
  if (still) return <View>{children}</View>;
  return (
    <Animated.View entering={FadeInDown.duration(280).delay(Math.min(order, LAST_STEP) * STEP_MS)}>
      {children}
    </Animated.View>
  );
}

export interface TabEvents {
  addListener(event: 'transitionStart' | 'focus', then: () => void): () => void;
}

/** A tab's screen rises into place when its tab is chosen, but not on coming back to it from a page */
export function TabIn({ navigation, children }: { navigation: TabEvents; children: ReactNode }) {
  const still = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    const settle = () => y.set(withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }));
    const chosen = navigation.addListener('transitionStart', () => {
      y.set(14);
      settle();
    });
    // Whatever stopped the movement half-way, the screen is in its place when it is seen again
    const seen = navigation.addListener('focus', settle);
    return () => {
      chosen();
      seen();
    };
  }, [navigation, still, y]);
  const style = useAnimatedStyle(() => ({ flex: 1, transform: [{ translateY: y.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** The parts of a screen, coming in one after another */
export function Stagger({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((child, i) => (
    <Rise key={(child as { key?: string }).key ?? i} order={i}>
      {child}
    </Rise>
  ));
}

/** True while the card is dragged aside or open (SwipeRow): letting go of it is not a press */
export const Swiped = createContext<RefObject<boolean> | null>(null);

/**
 * A Pressable whose content gives a little under the finger. The size and look stay on the Pressable;
 * `className` and `style` work as they do there. React Native's own Animated, not Reanimated: every scroll
 * begins with a finger on a card, and Reanimated commits the whole screen for each frame (ShrinkHeader).
 */
export function PressCard({
  children,
  onPress,
  onPressIn,
  onPressOut,
  className,
  ...rest
}: Omit<PressableProps, 'children'> & { children: ReactNode; className?: string }) {
  const { name } = useTheme();
  const swiped = useContext(Swiped);
  // High contrast: a white card has an outline, as Card does
  const line = name === 'highContrast' && className?.includes('bg-') ? 'border border-ink-900' : '';
  const still = useReducedMotion();
  const [scale] = useState(() => new NativeAnimated.Value(1));
  const to = (toValue: number, duration: number) => {
    if (still) return;
    NativeAnimated.timing(scale, {
      toValue,
      duration,
      easing: NativeEasing.out(NativeEasing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  return (
    <NativeAnimated.View style={{ transform: [{ scale }] }}>
      <Pressable
        {...rest}
        onPress={(e) => {
          if (!swiped?.current) onPress?.(e);
        }}
        className={`${className ?? ''} ${line}`}
        onPressIn={(e) => {
          to(0.97, 100);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          to(1, 180);
          onPressOut?.(e);
        }}
      >
        {children}
      </Pressable>
    </NativeAnimated.View>
  );
}

/** Grows up from its foot, `delay` ms after it appears (the bars of the meter) */
export function GrowUp({
  delay = 0,
  height,
  ...rest
}: ComponentProps<typeof View> & { delay?: number; height: number }) {
  const still = useReducedMotion();
  const share = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still)
      share.set(
        withDelay(delay, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })),
      );
  }, [delay, share, still]);
  const style = useAnimatedStyle(() => ({ height: height * share.get() }));
  return (
    <Animated.View style={style}>
      <View {...rest} style={{ flex: 1 }} />
    </Animated.View>
  );
}
