// Source of truth: docs/06_DESIGN_DOC.md section 9 (copied as written). Change the doc and this file together.

export const color = {
  light: {
    canvas: '#F3F3F1',
    surface: '#FFFFFF',
    surface2: '#F7F7F5',
    line: '#E6E6E3',
    lineStrong: '#8C9097',
    ink900: '#111214',
    ink600: '#5B5F66',
    ink400: '#686C74',
    brand50: '#E3F4EF',
    brand600: '#0E7C6B',
    brand700: '#0A6457',
    gradientBrand: ['#23854A', '#0F6B3A'], // white text on it
    covered50: '#E3F5E8',
    covered600: '#1F7A43',
    coveredDot: '#2E9D57',
    expiring50: '#FFF1DA',
    expiring700: '#8A5300',
    expiringDot: '#B87500',
    expired50: '#FDE7E5',
    expired700: '#B3261E',
    expiredDot: '#E5483B',
    info600: '#2457C5',
    highlight400: '#F5B400',
    overlay: 'rgba(17,18,20,0.45)',
  },
  dark: {
    canvas: '#0F1011',
    surface: '#1A1B1D',
    surface2: '#232427',
    line: '#2E3033',
    ink900: '#F2F2F0',
    ink600: '#A3A6AB',
    brand: '#3DD6AE',
    covered: '#5CCB7E',
    expiring: '#F2B24C',
    expired: '#FF7A6E',
    tabbar: '#000000',
    primaryButton: '#F2F2F0',
    primaryButtonText: '#111214',
  },
} as const;

export const radius = { sm: 12, md: 16, lg: 24, xl: 32, pill: 999 } as const;
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;

export const type = {
  metricXl: { size: 56, line: 60, weight: '600', tracking: -0.015 },
  metricL: { size: 40, line: 44, weight: '600', tracking: -0.01 },
  display: { size: 34, line: 40, weight: '600', tracking: -0.01 },
  title: { size: 24, line: 30, weight: '600', tracking: -0.005 },
  headline: { size: 20, line: 26, weight: '600', tracking: 0 },
  bodyL: { size: 17, line: 24, weight: '500', tracking: 0 },
  body: { size: 16, line: 24, weight: '400', tracking: 0 },
  label: { size: 14, line: 20, weight: '500', tracking: 0 },
  caption: { size: 13, line: 18, weight: '400', tracking: 0 },
  micro: { size: 12, line: 16, weight: '500', tracking: 0.01 },
} as const;

/**
 * The app's sizes. Smaller than `type` (the website's), which wrapped and cut words on a 360 dp phone,
 * the usual Android width.
 */
export const phoneType: Record<
  keyof typeof type,
  { size: number; line: number; weight: string; tracking: number }
> = {
  metricXl: { size: 42, line: 48, weight: '600', tracking: -0.015 },
  metricL: { size: 28, line: 34, weight: '600', tracking: -0.01 },
  display: { size: 26, line: 32, weight: '600', tracking: -0.01 },
  title: { size: 18, line: 24, weight: '600', tracking: -0.005 },
  headline: { size: 16, line: 22, weight: '600', tracking: 0 },
  bodyL: { size: 15, line: 22, weight: '500', tracking: 0 },
  body: { size: 14, line: 20, weight: '400', tracking: 0 },
  label: { size: 13, line: 18, weight: '500', tracking: 0 },
  caption: { size: 12, line: 16, weight: '400', tracking: 0 },
  micro: { size: 11, line: 14, weight: '500', tracking: 0.01 },
};

export const hindi = { lineHeightAdd: 4, tracking: 0 } as const;
export const simpleMode = { textScale: 1.2, lineScale: 1.05, minTarget: 56 } as const;

export const elevation = {
  0: 'none',
  1: '0 2 8 rgba(17,18,20,0.06)',
  2: '0 8 24 rgba(17,18,20,0.18)',
  3: '0 -8 32 rgba(17,18,20,0.16)',
} as const;

export const motion = {
  press: { duration: 100, scale: 0.97 },
  sheet: { open: 300, close: 220 },
  bars: { duration: 600, stagger: 20 },
} as const;
