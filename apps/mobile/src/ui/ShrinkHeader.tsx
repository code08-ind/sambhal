// A tab's header (06_DESIGN_DOC.md section 5.1): a large title that shrinks into a 56 dp bar as the page
// is scrolled, with its buttons always in reach. The page scrolls under it.
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';

const COMPACT = 56;
/** `headline` over `display` */
const SMALL = 0.77;
const PAD = 32;

export function useShrinkHeader() {
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });
  // One line of title beside 48 dp buttons, until it is measured
  const [row, setRow] = useState(48);
  return { y, onScroll, row, setRow, /** Room to leave above the page */ height: row + PAD };
}

export function ShrinkHeader({
  header: { y, row, setRow },
  title,
  actions,
}: {
  header: { y: SharedValue<number>; row: number; setRow: (h: number) => void };
  title: ReactNode;
  actions?: ReactNode;
}) {
  const { palette } = useTheme();
  const still = useReducedMotion();
  const full = row + PAD;
  const compact = Math.max(COMPACT, row * SMALL + 8);
  const range = [0, Math.max(1, full - compact)];
  // Only moved, never resized: a new height on each frame makes Android lay the page out again while it
  // scrolls. The box slides up behind the status bar, and what is in it back down by half, so it stays in
  // the middle of the part that is seen. With "remove animations" on, it only scrolls away with the page.
  const box = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: still
          ? -y.get()
          : interpolate(y.get(), range, [0, compact - full], Extrapolation.CLAMP),
      },
    ],
  }));
  const inside = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: still
          ? 0
          : interpolate(y.get(), range, [0, (full - compact) / 2], Extrapolation.CLAMP),
      },
    ],
  }));
  const text = useAnimatedStyle(() => ({
    transform: [
      { scale: still ? 1 : interpolate(y.get(), range, [1, SMALL], Extrapolation.CLAMP) },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: full,
          zIndex: 1,
          paddingHorizontal: 16,
          justifyContent: 'center',
          overflow: 'hidden',
          backgroundColor: palette.canvas,
        },
        box,
      ]}
    >
      <Animated.View
        onLayout={(e) => setRow(Math.round(e.nativeEvent.layout.height))}
        style={[
          {
            flexShrink: 0,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          },
          inside,
        ]}
      >
        <Animated.View style={[{ flex: 1, transformOrigin: 'left center' }, text]}>
          {title}
        </Animated.View>
        {actions ? <View className="shrink-0 flex-row gap-2">{actions}</View> : null}
      </Animated.View>
    </Animated.View>
  );
}
