// One Tailwind preset for NativeWind (apps/mobile) and Tailwind (apps/web).
// Colours point at CSS variables, so the same class (`bg-surface`) works in every theme:
// the app sets the variables with NativeWind's `vars()`, the web with `web.css`.

import { brandGradient, light, tokenName, type Palette } from './themes';
import { radius, type } from './tokens';

const colors: Record<string, string> = {
  transparent: 'transparent',
  current: 'currentColor',
  white: '#FFFFFF',
  black: '#000000',
  'brand-start': brandGradient.start,
  'brand-end': brandGradient.end,
  'on-brand': brandGradient.text,
};
for (const key of Object.keys(light) as (keyof Palette)[]) {
  const name = tokenName(key);
  colors[name] = `rgb(var(--color-${name}) / <alpha-value>)`;
}

// Pixel values throughout: NativeWind turns rem into 14 px, so rem would not match the designs.
const px = (n: number) => `${n}px`;

// Tailwind's usual spacing steps (1 = 4 px), written in px. Section 4.1's space-1 to space-10 are the same steps.
const spacing: Record<string, string> = { px: '1px', 0: '0px' };
for (const step of [
  0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 26, 28, 32, 36, 40,
  44, 48, 52, 56, 60, 64, 72, 80, 96,
]) {
  spacing[String(step)] = px(step * 4);
}

const fontSize: Record<
  string,
  [string, { lineHeight: string; letterSpacing: string; fontWeight: string }]
> = {};
for (const [key, t] of Object.entries(type)) {
  const name = key.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(); // metricXl -> metric-xl
  fontSize[name] = [
    px(t.size),
    {
      lineHeight: px(t.line),
      // Tracking is a fraction of the size; React Native needs it in px
      letterSpacing: px(Math.round(t.size * t.tracking * 100) / 100),
      fontWeight: t.weight,
    },
  ];
}

const preset = {
  content: [],
  darkMode: 'class' as const,
  theme: {
    colors,
    spacing,
    fontSize,
    borderRadius: {
      none: '0px',
      sm: px(radius.sm),
      md: px(radius.md),
      lg: px(radius.lg),
      xl: px(radius.xl),
      pill: px(radius.pill),
      full: '9999px',
    },
    fontFamily: {
      // Latin text; Hindi uses `font-hindi` (section 3.1)
      sans: ['Inter', 'system-ui', 'sans-serif'],
      hindi: ['NotoSansDevanagari', 'Noto Sans Devanagari', 'sans-serif'],
    },
    extend: {
      boxShadow: {
        // Section 4.3; dark theme uses no shadows
        1: '0 2px 8px rgba(17,18,20,0.06)',
        2: '0 8px 24px rgba(17,18,20,0.18)',
        3: '0 -8px 32px rgba(17,18,20,0.16)',
      },
    },
  },
};

export default preset;
