// The app's movement (06_DESIGN_DOC.md section 4.5). Everything stands still when the phone's
// "remove animations" is on.
import { Children, type ComponentProps, type ReactNode, useEffect } from 'react';
import { Pressable, type PressableProps, View } from 'react-native';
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

/** The parts of a screen, coming in one after another */
export function Stagger({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((child, i) => (
    <Rise key={(child as { key?: string }).key ?? i} order={i}>
      {child}
    </Rise>
  ));
}

/**
 * A Pressable whose content gives a little under the finger. The size and look stay on the Pressable;
 * `className` and `style` work as they do there.
 */
export function PressCard({
  children,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'children'> & { children: ReactNode; className?: string }) {
  const still = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const to = (v: number, ms: number) => {
    if (!still) scale.set(withTiming(v, { duration: ms, easing: Easing.out(Easing.cubic) }));
  };
  return (
    <Animated.View style={style}>
      <Pressable
        {...rest}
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
    </Animated.View>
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
