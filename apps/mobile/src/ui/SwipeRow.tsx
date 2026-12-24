// Swipe a card to the left for its quickest actions (06_DESIGN_DOC.md section 5.10). Only a shortcut:
// the same actions are on the card's own page, so screen readers skip these. Not in Simple Mode.
//
// A long list has one of these around every card, so a card that is only scrolled past costs next to
// nothing: no gesture handler of its own (React Native's touches are enough for a drag to the side), and
// the buttons are drawn when a drag begins.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';
import type { LucideIcon } from './icons';
import { Swiped } from './motion';
import { Text } from './Text';
import { useUi } from './useUi';

export interface SwipeAction {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** The usual one: in ink */
  main?: boolean;
}

/** An action's width with the gap before it */
const ACTION = 92;
/** Sideways this far, and more sideways than down, before it is a swipe and not a scroll */
const START = 12;
const MOVE_MS = 200;

/** Closes the card that is open: one at a time */
let closeOpen: (() => void) | null = null;

export function SwipeRow({
  actions,
  children,
}: {
  actions: readonly SwipeAction[];
  children: ReactNode;
}) {
  const { simple } = useUi();
  if (simple || !actions.length) return children;
  return <Row actions={actions}>{children}</Row>;
}

function Row({ actions, children }: { actions: readonly SwipeAction[]; children: ReactNode }) {
  const { palette } = useTheme();
  const still = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  // Dragged or open: the buttons are there, and letting go of the card is not a press
  const moved = useRef(false);
  const [state, setState] = useState<'shut' | 'dragged' | 'open'>('shut');
  const width = actions.length * ACTION;
  const at = useRef(0);
  const close = useRef(() => settle(false));

  function settle(open: boolean, then?: () => void) {
    at.current = open ? -width : 0;
    if (open) {
      if (closeOpen !== close.current) closeOpen?.();
      closeOpen = close.current;
      setState('open');
    } else if (closeOpen === close.current) closeOpen = null;
    Animated.timing(x, {
      toValue: at.current,
      duration: still ? 0 : MOVE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished && !open) {
        moved.current = false;
        setState('shut');
      }
      then?.();
    });
  }
  // The latest one, for a drag that began before this drawing and for the next card's
  const latest = useRef({ settle, width });
  useEffect(() => {
    latest.current = { settle, width };
    close.current = () => latest.current.settle(false);
  });
  useEffect(
    () => () => {
      if (closeOpen === close.current) closeOpen = null;
    },
    [],
  );

  // eslint-disable-next-line react-hooks/refs -- read while a finger moves, never while drawing
  const [pan] = useState(() => {
    const place = (dx: number) =>
      Math.max(-latest.current.width, Math.min(0, at.current + dx / (at.current ? 1 : 1.2)));
    return PanResponder.create({
      // Before the card's own press: a drag to the side is taken from it
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Math.abs(g.dx) > START &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.5 &&
        (g.dx < 0 || at.current !== 0),
      onPanResponderGrant: () => {
        moved.current = true;
        setState((s) => (s === 'shut' ? 'dragged' : s));
      },
      onPanResponderMove: (_e, g) => x.setValue(place(g.dx)),
      // Once it is a swipe the list doesn't take it back
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) =>
        latest.current.settle(place(g.dx) + g.vx * 60 < -latest.current.width / 2),
      onPanResponderTerminate: () => latest.current.settle(false),
    });
  });

  return (
    <View {...pan.panHandlers}>
      {state === 'shut' ? null : (
        <View
          className="absolute bottom-0 right-0 top-0 flex-row"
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
              // The card is back in its place before it may go from the list
              onPress={() => settle(false, onPress)}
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
      )}
      <Animated.View style={{ transform: [{ translateX: x }] }}>
        <Swiped.Provider value={moved}>{children}</Swiped.Provider>
        {state === 'open' ? (
          // A tap on the open card puts it back
          <Pressable
            accessible={false}
            aria-hidden
            focusable={false}
            importantForAccessibility="no"
            onPress={() => settle(false)}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}
