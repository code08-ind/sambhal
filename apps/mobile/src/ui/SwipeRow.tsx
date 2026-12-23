// Swipe a card to the left for its quickest actions (06_DESIGN_DOC.md section 5.10). Only a shortcut:
// the same actions are on the card's own page, so screen readers skip these. Not in Simple Mode.
import { type ReactNode, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { Swiped } from './motion';
import { useTheme } from '@/theme/ThemeProvider';
import type { LucideIcon } from './icons';
import { Text } from './Text';
import { useUi } from './useUi';

export interface SwipeAction {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** The usual one: in ink */
  main?: boolean;
}

/** Unseen until the card moves: its rounded corners would show them */
function Behind({ progress, children }: { progress: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: progress.get() > 0.02 ? 1 : 0 }));
  return <Animated.View style={[{ flexDirection: 'row' }, style]}>{children}</Animated.View>;
}

/** An action's width with the gap before it */
const ACTION = 92;

let open: SwipeableMethods | null = null;

export function SwipeRow({
  actions,
  children,
}: {
  actions: readonly SwipeAction[];
  children: ReactNode;
}) {
  const { simple } = useUi();
  const { palette } = useTheme();
  const moved = useRef(false);
  // The buttons are drawn at the first drag: most cards are only scrolled past
  const [dragged, setDragged] = useState(false);
  const mine = useRef<SwipeableMethods>(null);
  if (simple || !actions.length) return children;
  return (
    <ReanimatedSwipeable
      ref={mine}
      friction={1.5}
      overshootRight={false}
      dragOffsetFromRight={-16}
      onSwipeableOpenStartDrag={() => {
        moved.current = true;
        setDragged(true);
      }}
      // Once the finger has left: letting go must not press the card
      onSwipeableWillClose={() =>
        setTimeout(() => {
          moved.current = false;
        }, 250)
      }
      onSwipeableWillOpen={() => {
        // One card open at a time
        if (open !== mine.current) open?.close();
        open = mine.current;
      }}
      renderRightActions={(progress, _translation, methods) => {
        if (!dragged) return <View style={{ width: actions.length * ACTION }} />;
        return (
          <Behind progress={progress}>
            <View
              className="flex-row"
              aria-hidden
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {actions.map(({ icon: Icon, label, onPress, main }) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  focusable={false}
                  onPress={() => {
                    methods.close();
                    // The card is back in its place before it may go from the list
                    setTimeout(onPress, 220);
                  }}
                  className={`ml-2 w-[84px] items-center justify-center gap-1 rounded-lg px-1 active:opacity-80 ${main ? 'bg-primary' : 'bg-brand-50'}`}
                >
                  <Icon
                    size={22}
                    color={main ? palette.onPrimary : palette.ink900}
                    strokeWidth={1.75}
                  />
                  <Text
                    variant="caption"
                    weight="600"
                    tone={main ? 'on-primary' : 'ink-900'}
                    className="text-center"
                    numberOfLines={2}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Behind>
        );
      }}
    >
      <Swiped.Provider value={moved}>{children}</Swiped.Provider>
    </ReanimatedSwipeable>
  );
}
