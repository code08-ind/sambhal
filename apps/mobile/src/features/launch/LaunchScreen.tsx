// Launch (Designs/Launch, 06_DESIGN_DOC.md section 6.0): the first screen on a new install.
// Always the green brand gradient, in every theme. Leads to Welcome or Log in.
//
// Motion (Launch "Anim 0ms" frame): objects fly in from their nearest corner (600 ms spring, 60 ms
// stagger); the logo scales 0.6 → 1 with a 400 ms fade; the tagline fades up 300 ms later; the
// buttons slide up last. With Reduce Motion on, everything only fades in.
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentType, useEffect } from 'react';
import { Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { usePrefs } from '@/prefs/store';
import { Text, useUi } from '@/ui';
import {
  Fridge,
  GlassChip,
  Invoice,
  LaunchBackground,
  LogoTile,
  PhoneAndKey,
  ReceiptAndCalendar,
  ScooterAndShield,
  WasherAndTv,
} from './LaunchArt';

type ChipKey = 'launch.chipCovered' | 'launch.chipDays' | 'launch.chipRenews';

interface Piece {
  Art: ComponentType;
  width: number;
  /** Where it sits, partly off-screen; 'centre' centres it horizontally */
  place: { top?: number; bottom?: number; left?: number; right?: number; centre?: true };
  rotate: number;
  /** The corner (or edge) it flies in from: -1 left/top, 1 right/bottom */
  from: [x: -1 | 0 | 1, y: -1 | 1];
  chip: { key: ChipKey; tone: 'brand' | 'expiring'; dot?: boolean; style: ViewStyle };
}

// Positions and angles from Design Code/launch
const pieces: readonly Piece[] = [
  {
    Art: Fridge,
    width: 124,
    place: { top: -24, left: -24 },
    rotate: -12,
    from: [-1, -1],
    chip: {
      key: 'launch.chipCovered',
      tone: 'brand',
      dot: true,
      style: { bottom: -8, right: 4, transform: [{ rotate: '6deg' }] },
    },
  },
  {
    Art: Invoice,
    width: 104,
    place: { top: -16, centre: true },
    rotate: 6,
    from: [0, -1],
    chip: {
      key: 'launch.chipDays',
      tone: 'brand',
      style: { bottom: -8, left: -12, transform: [{ rotate: '-6deg' }] },
    },
  },
  {
    Art: PhoneAndKey,
    width: 132,
    place: { top: -12, right: -20 },
    rotate: 12,
    from: [1, -1],
    chip: {
      key: 'launch.chipRenews',
      tone: 'expiring',
      style: { bottom: 8, right: 24, transform: [{ rotate: '-6deg' }] },
    },
  },
  {
    Art: WasherAndTv,
    width: 142,
    place: { bottom: -24, left: -20 },
    rotate: 6,
    from: [-1, 1],
    chip: {
      key: 'launch.chipCovered',
      tone: 'brand',
      dot: true,
      style: { top: 8, left: 8, transform: [{ rotate: '-6deg' }] },
    },
  },
  {
    Art: ReceiptAndCalendar,
    width: 112,
    place: { bottom: -12, centre: true },
    rotate: -6,
    from: [0, 1],
    chip: {
      key: 'launch.chipRenews',
      tone: 'expiring',
      style: { top: -8, left: 8, transform: [{ rotate: '3deg' }] },
    },
  },
  {
    Art: ScooterAndShield,
    width: 136,
    place: { bottom: -20, right: -20 },
    rotate: -12,
    from: [1, 1],
    chip: {
      key: 'launch.chipDays',
      tone: 'brand',
      style: { top: 0, right: 28, transform: [{ rotate: '6deg' }] },
    },
  },
];

export const STAGGER_MS = 60;
const FLY_DISTANCE = 160;
/** The design is drawn on a 884 dp tall screen; shorter phones get smaller objects */
const DESIGN_HEIGHT = 884;

/** 0 → 1 progress for one part of the entrance */
function useEntrance(delay: number, kind: 'spring' | 'fade', duration: number, reduced: boolean) {
  const progress = useSharedValue(0);
  useEffect(() => {
    const motion = reduced
      ? withTiming(1, { duration: 300 })
      : kind === 'spring'
        ? withSpring(1, { duration: 600, dampingRatio: 0.72 })
        : withTiming(1, { duration, easing: Easing.out(Easing.cubic) });
    progress.value = reduced ? motion : withDelay(delay, motion);
  }, [delay, kind, duration, reduced, progress]);
  return progress;
}

const fadeIn = (p: SharedValue<number>, end = 1) => {
  'worklet';
  return interpolate(p.value, [0, end], [0, 1], Extrapolation.CLAMP);
};

function FlyingPiece({ piece, index, scale }: { piece: Piece; index: number; scale: number }) {
  const { t } = useUi();
  const reduced = useReducedMotion();
  const progress = useEntrance(index * STAGGER_MS, 'spring', 600, reduced);
  const [fx, fy] = piece.from;
  const animated = useAnimatedStyle(() => {
    const away = reduced ? 0 : (1 - progress.value) * FLY_DISTANCE;
    return {
      opacity: fadeIn(progress, 0.4),
      transform: [
        { translateX: fx * away },
        { translateY: fy * away },
        { rotate: `${piece.rotate}deg` },
        { scale },
      ],
    };
  });
  const { centre, ...edges } = piece.place;
  const { chip, Art } = piece;
  return (
    <Animated.View
      style={[
        { position: 'absolute', ...edges },
        centre ? { left: '50%', marginLeft: -piece.width / 2 } : null,
        { transformOrigin: edges.top !== undefined ? 'top' : 'bottom' },
        // Drop shadow under each object (Android; iOS draws them flat)
        {
          filter: [
            {
              dropShadow: {
                offsetX: 0,
                offsetY: 16,
                standardDeviation: 12,
                color: 'rgba(7, 46, 24, 0.34)',
              },
            },
          ],
        },
        animated,
      ]}
    >
      <Art />
      <GlassChip label={t(chip.key)} tone={chip.tone} dot={chip.dot} style={chip.style} />
    </Animated.View>
  );
}

export function LaunchScreen() {
  const { t, language } = useUi();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const scale = Math.min(1, Math.max(0.7, height / DESIGN_HEIGHT));

  const logo = useEntrance(0, 'fade', 400, reduced);
  const words = useEntrance(300, 'fade', 300, reduced);
  const actions = useEntrance(600, 'fade', 300, reduced);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: fadeIn(logo),
    transform: [{ scale: reduced ? 1 : 0.6 + 0.4 * logo.value }],
  }));
  const wordsStyle = useAnimatedStyle(() => ({
    opacity: fadeIn(words),
    transform: [{ translateY: reduced ? 0 : (1 - words.value) * 12 }],
  }));
  const actionsStyle = useAnimatedStyle(() => ({
    opacity: fadeIn(actions),
    transform: [{ translateY: reduced ? 0 : (1 - actions.value) * 32 }],
  }));

  const go = (path: '/welcome' | '/log-in') => {
    if (path === '/log-in') usePrefs.getState().setOnboarded();
    router.push(path);
  };

  return (
    <View className="flex-1 overflow-hidden">
      <StatusBar style="light" />
      <LaunchBackground />
      <View
        className="absolute inset-0"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {pieces.map((piece, i) => (
          <FlyingPiece key={i} piece={piece} index={i} scale={scale} />
        ))}
      </View>

      <View className="flex-1 items-center justify-center px-5">
        <Animated.View
          style={logoStyle}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <LogoTile />
        </Animated.View>

        {/* Animated.View takes no className: layout lives on plain Views, motion on the animated ones */}
        <Animated.View style={[wordsStyle, { marginTop: 20, maxWidth: 330, alignItems: 'center' }]}>
          <Text
            accessibilityRole="header"
            variant="display"
            tone="on-brand"
            style={{ fontSize: 40, lineHeight: 48, fontFamily: 'Inter_600SemiBold' }}
          >
            {t('app.name', { lng: 'en' })}
          </Text>
          {/* The wordmark stays in Latin letters; Hindi adds the Devanagari name under it */}
          {language === 'hi' ? (
            <Text variant="title" weight="500" tone="on-brand">
              {t('app.name')}
            </Text>
          ) : null}
          {/* The Hindi motto shows in both languages; it is part of the brand */}
          <Text
            variant="title"
            weight={language === 'hi' ? '600' : '500'}
            tone="on-brand"
            className="mt-3 text-center"
            style={{
              fontFamily: `NotoSansDevanagari_${language === 'hi' ? '600SemiBold' : '500Medium'}`,
              lineHeight: 34,
            }}
          >
            {t('launch.motto')}
          </Text>
          <Text variant="bodyL" tone="on-brand" className="mt-1.5 text-center">
            {t('launch.tagline')}
          </Text>
        </Animated.View>

        <Animated.View
          style={[actionsStyle, { marginTop: 32, width: '100%', alignItems: 'center', gap: 8 }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('launch.getStarted')}
            onPress={() => go('/welcome')}
            className="min-h-14 w-full flex-row items-center justify-center gap-2 rounded-pill bg-white active:scale-[0.98]"
            style={{ boxShadow: '0 12px 28px rgba(7, 46, 24, 0.24)' }}
          >
            <Text variant="bodyL" weight="600" style={{ color: '#0F6B3A' }}>
              {`${t('launch.getStarted')} →`}
            </Text>
          </Pressable>
          <View className="flex-row flex-wrap items-center justify-center gap-1">
            <Text variant="body" tone="on-brand">
              {t('launch.haveAccount')}
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => go('/log-in')}
              className="min-h-12 justify-center px-1"
            >
              <Text
                variant="body"
                weight="600"
                tone="on-brand"
                style={{ textDecorationLine: 'underline' }}
              >
                {t('launch.logIn')}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}
