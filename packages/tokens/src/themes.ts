// Full palettes for each theme, built from `color` in index.ts.
// Every theme has the same keys, so a screen can use any of them without knowing which theme is on.
// Where the Design Doc gives no dark value, the value comes from the Stitch design system notes
// (Design Code/sambhal_calm_paper_design_system.md) or the prototype; see the comments.

import { color } from './tokens';

const l = color.light;
const d = color.dark;

export type ThemeName = 'light' | 'dark' | 'highContrast';

export interface Palette {
  canvas: string;
  surface: string;
  surface2: string;
  line: string;
  lineStrong: string;
  ink900: string;
  ink600: string;
  ink400: string;
  brand50: string;
  brand600: string;
  brand700: string;
  covered50: string;
  covered600: string;
  coveredDot: string;
  expiring50: string;
  expiring700: string;
  expiringDot: string;
  expired50: string;
  expired700: string;
  expiredDot: string;
  info600: string;
  highlight400: string;
  /** Text on highlight-400 (the Plus / Family badge) */
  onHighlight: string;
  /** Primary button fill and its text (section 5.3) */
  primary: string;
  onPrimary: string;
  /** Floating tab bar, its icons, and the active pill (section 5.2) */
  tabbar: string;
  onTabbar: string;
  tabbarActive: string;
  onTabbarActive: string;
}

export const light: Palette = {
  canvas: l.canvas,
  surface: l.surface,
  surface2: l.surface2,
  line: l.line,
  lineStrong: l.lineStrong,
  ink900: l.ink900,
  ink600: l.ink600,
  ink400: l.ink400,
  brand50: l.brand50,
  brand600: l.brand600,
  brand700: l.brand700,
  covered50: l.covered50,
  covered600: l.covered600,
  coveredDot: l.coveredDot,
  expiring50: l.expiring50,
  expiring700: l.expiring700,
  expiringDot: l.expiringDot,
  expired50: l.expired50,
  expired700: l.expired700,
  expiredDot: l.expiredDot,
  info600: l.info600,
  highlight400: l.highlight400,
  onHighlight: l.ink900,
  primary: l.ink900,
  onPrimary: '#FFFFFF',
  tabbar: l.ink900,
  onTabbar: '#FFFFFF',
  tabbarActive: '#FFFFFF',
  onTabbarActive: l.ink900,
};

export const dark: Palette = {
  canvas: d.canvas,
  surface: d.surface,
  surface2: d.surface2,
  line: d.line,
  // Not in the Design Doc: the light value still passes 3:1 on the dark surface (see tokens.test.ts)
  lineStrong: l.lineStrong,
  ink900: d.ink900,
  ink600: d.ink600,
  // Stitch notes: secondary text and ink-400 share one dark value
  ink400: d.ink600,
  // Brand tint background: from the prototype (prototype/index.html, --tint)
  brand50: '#173328',
  brand600: d.brand,
  brand700: d.brand,
  // Status chip backgrounds: Stitch notes ("15% tint")
  covered50: '#24352C',
  covered600: d.covered,
  coveredDot: d.covered,
  expiring50: '#3A3224',
  expiring700: d.expiring,
  expiringDot: d.expiring,
  expired50: '#3C2929',
  expired700: d.expired,
  expiredDot: d.expired,
  // Not in the Design Doc or Stitch notes: a light blue that passes 4.5:1 on the dark surface
  info600: '#8AB4F8',
  highlight400: l.highlight400,
  onHighlight: l.ink900,
  primary: d.primaryButton,
  onPrimary: d.primaryButtonText,
  tabbar: d.tabbar,
  onTabbar: '#FFFFFF',
  tabbarActive: '#FFFFFF',
  onTabbarActive: l.ink900,
};

// Section 2.3: light theme with ink-600 -> ink-900 and line -> line-strong.
// Card outlines, chip borders and "no gradients" are handled in components (see `highContrastRules`).
export const highContrast: Palette = {
  ...light,
  ink600: l.ink900,
  ink400: l.ink900,
  line: l.lineStrong,
};

export const highContrastRules = {
  cardOutline: { width: 1, color: l.ink900 },
  chipBorderWidth: 1.5,
  gradients: false,
} as const;

export const themes: Record<ThemeName, Palette> = { light, dark, highContrast };

/** Same in every theme and language (section 3.5). White text only on it. */
export const brandGradient = {
  start: l.gradientBrand[0],
  end: l.gradientBrand[1],
  angle: 135,
  text: '#FFFFFF',
} as const;

/** Backdrop behind sheets and dialogs */
export const overlay = { light: l.overlay, dark: 'rgba(0,0,0,0.6)' } as const;

/** Tailwind class name for each palette key: `surface2` -> `surface-2`, `ink900` -> `ink-900` */
export function tokenName(key: keyof Palette): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/([a-z])(\d)/g, '$1-$2')
    .toLowerCase();
}

/** `#0E7C6B` -> `14 124 107`, the form Tailwind needs to support opacity modifiers */
export function hexToRgbChannels(hex: string): string {
  const h = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`Expected a 6-digit hex colour, got ${hex}`);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ');
}

/** CSS variables for one theme: `{ '--color-surface-2': '247 247 245', ... }` */
export function themeVars(palette: Palette): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of Object.keys(palette) as (keyof Palette)[]) {
    out[`--color-${tokenName(key)}`] = hexToRgbChannels(palette[key]);
  }
  return out;
}
