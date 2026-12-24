// A small stand-in for react-native-reanimated in Jest. Reanimated's own mock starts its native
// runtime, which fails under Jest with Reanimated 4 and Worklets. Covers only what the app uses;
// add to it as screens use more. Animations finish at once.
import { useRef } from 'react';
import { FlatList, ScrollView, View } from 'react-native';

const interpolate = (value: number, input: number[], output: number[]) => {
  const [i0 = 0, i1 = 1] = input;
  const [o0 = 0, o1 = 1] = output;
  const t = Math.min(1, Math.max(0, (value - i0) / (i1 - i0)));
  return o0 + t * (o1 - o0);
};

// An entering animation, whatever is asked of it
const chain: Record<string, () => unknown> = {};
for (const step of ['duration', 'delay', 'easing']) chain[step] = () => chain;

const stub = {
  __esModule: true,
  default: { FlatList, ScrollView, View },
  FadeIn: chain,
  FadeInDown: chain,
  ZoomIn: chain,
  FadeInUp: chain,
  FadeOut: chain,
  FadeOutUp: chain,
  LinearTransition: chain,
  SlideInDown: chain,
  Easing: { out: () => (t: number) => t, cubic: (t: number) => t, linear: (t: number) => t },
  Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
  interpolate,
  useSharedValue: <T>(initial: T) => {
    const box = useRef({
      value: initial,
      get: () => box.value,
      set: (v: T) => {
        box.value = v;
      },
    }).current;
    return box;
  },
  useAnimatedStyle: <T>(build: () => T) => build(),
  useAnimatedScrollHandler: () => () => undefined,
  useReducedMotion: () => false,
  withDelay: <T>(_ms: number, animation: T) => animation,
  withRepeat: <T>(animation: T) => animation,
  withSpring: <T>(to: T) => to,
  withTiming: <T>(to: T) => to,
};

export = stub;
