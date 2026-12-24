// Sambhal's own waiting sign: the bill mark with a ring turning round it. The website has the same one
// (apps/web/src/components/Loader.tsx). Buttons and small rows keep the phone's spinner.
import { brandGradient, themes } from '@sambhal/tokens';
import { useEffect } from 'react';
import { useColorScheme, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

const DEEP = brandGradient.end;

/** The folded bill with a check, as on the app's icon (assets/icon.svg) */
export function BillMark({ size, onLight }: { size: number; onLight?: boolean }) {
  const paper = onLight ? DEEP : '#FFFFFF';
  return (
    <Svg width={size} height={size * 1.25} viewBox="8 4 32 40" fill="none">
      <Path
        d="M12 10C12 8.343 13.343 7 15 7H28L36 15V31.5L23.5 40.5L12 31.5V10Z"
        fill={paper}
        stroke={paper}
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <Path d="M28 7V15H36Z" fill="#A9D8BB" stroke="#A9D8BB" strokeWidth={1.4} />
      <Path
        d="M17.5 24.5L22.5 29.5L31.5 19.5"
        stroke={onLight ? '#FFFFFF' : DEEP}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Loader({ label, size = 64 }: { label: string; size?: number }) {
  const still = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!still)
      turn.set(withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1, false));
  }, [still, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={[{ position: 'absolute', width: size, height: size }, style]}>
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Circle cx={32} cy={32} r={29} stroke="#2EA05A" strokeOpacity={0.2} strokeWidth={4} />
          <Path
            d="M32 3a29 29 0 0 1 29 29"
            stroke="#2EA05A"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
      <BillMark size={size * 0.38} onLight />
    </View>
  );
}

/** The whole screen, waiting */
export function LoadingScreen({ label = 'Sambhal' }: { label?: string }) {
  // Before the app's own theme is read there is only the phone's: no white flash in the dark
  const dark = useColorScheme() === 'dark';
  return (
    <View
      className="flex-1 items-center justify-center bg-canvas"
      style={dark ? { backgroundColor: themes.dark.canvas } : undefined}
    >
      <Loader label={label} />
    </View>
  );
}
