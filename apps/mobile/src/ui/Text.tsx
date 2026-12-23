import { Platform, Text as RNText, type TextProps } from 'react-native';
import { textStyle, type TypeVariant, type Weight } from './typography';
import { useUi } from './useUi';

export type Tone =
  | 'ink-900'
  | 'ink-600'
  | 'on-primary'
  | 'on-brand'
  | 'brand-600'
  | 'brand-700'
  | 'covered-600'
  | 'expiring-700'
  | 'expired-700'
  | 'on-highlight';

const toneClass: Record<Tone, string> = {
  'ink-900': 'text-ink-900',
  'ink-600': 'text-ink-600',
  'on-primary': 'text-on-primary',
  'on-brand': 'text-on-brand',
  'brand-600': 'text-brand-600',
  'brand-700': 'text-brand-700',
  'covered-600': 'text-covered-600',
  'expiring-700': 'text-expiring-700',
  'expired-700': 'text-expired-700',
  'on-highlight': 'text-on-highlight',
};

export interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  weight?: Weight;
  tone?: Tone;
  /** Counts and dates: digits keep the same width as they change */
  tabular?: boolean;
  className?: string;
}

// A title is broken into even lines, so that no single word is left on the last one
const HEADINGS = new Set<TypeVariant>(['display', 'title', 'headline']);
const webWrap = {
  even: { textWrap: 'balance' } as object,
  tidy: { textWrap: 'pretty' } as object,
};

/** All text in the app goes through this, so font, Hindi spacing and Simple Mode sizes are always right */
export function Text({
  variant = 'body',
  weight,
  tone = 'ink-900',
  tabular,
  className,
  style,
  ...rest
}: AppTextProps) {
  const { language, mode } = useUi();
  return (
    <RNText
      textBreakStrategy={HEADINGS.has(variant) ? 'balanced' : 'highQuality'}
      {...rest}
      className={`${toneClass[tone]} ${className ?? ''}`}
      style={[
        textStyle(variant, language, mode, weight),
        Platform.OS === 'web' ? (HEADINGS.has(variant) ? webWrap.even : webWrap.tidy) : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        style,
      ]}
    />
  );
}
