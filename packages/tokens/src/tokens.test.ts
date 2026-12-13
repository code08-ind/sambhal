import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  brandGradient,
  color,
  dark,
  highContrast,
  light,
  themes,
  tokenName,
  webCss,
} from './index';
import preset from './tailwind-preset';

// WCAG 2.2 relative luminance and contrast ratio
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const round = (n: number) => Math.round(n * 100) / 100;

describe('contrast (06_DESIGN_DOC.md section 2.5)', () => {
  it.each([
    ['ink-900 on canvas', light.ink900, light.canvas, 16.87],
    ['ink-900 on surface', light.ink900, light.surface, 18.74],
    ['ink-600 on surface', light.ink600, light.surface, 6.42],
    ['ink-400 on surface-2', light.ink400, light.surface2, 4.91],
    ['brand-600 on surface', light.brand600, light.surface, 5.1],
    ['brand-700 on brand-50', light.brand700, light.brand50, 6.21],
    ['covered-600 on covered-50', light.covered600, light.covered50, 4.71],
    ['expiring-700 on expiring-50', light.expiring700, light.expiring50, 5.68],
    ['expired-700 on expired-50', light.expired700, light.expired50, 5.52],
    ['white on gradient start', '#FFFFFF', brandGradient.start, 4.64],
    ['white on gradient end', '#FFFFFF', brandGradient.end, 6.59],
    ['dark text on canvas', dark.ink900, dark.canvas, 16.99],
    ['dark brand on surface', dark.brand600, dark.surface, 9.38],
  ])('%s is %s', (_name, fg, bg, expected) => {
    expect(round(contrast(fg, bg))).toBeCloseTo(expected, 1);
  });

  it('every theme passes AA for text and 3:1 for marks', () => {
    for (const [name, p] of Object.entries(themes)) {
      const text: [string, string][] = [
        [p.ink900, p.canvas],
        [p.ink900, p.surface],
        [p.ink600, p.surface],
        [p.ink400, p.surface2],
        [p.brand600, p.surface],
        [p.brand700, p.brand50],
        [p.covered600, p.covered50],
        [p.expiring700, p.expiring50],
        [p.expired700, p.expired50],
        [p.info600, p.surface],
        [p.onPrimary, p.primary],
        [p.onHighlight, p.highlight400],
        [p.onTabbarActive, p.tabbarActive],
      ];
      for (const [fg, bg] of text) {
        expect(contrast(fg, bg), `${name}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const mark of [p.coveredDot, p.expiringDot, p.expiredDot, p.lineStrong]) {
        expect(contrast(mark, p.surface), `${name}: ${mark} on surface`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('themes', () => {
  it('all themes have the same keys', () => {
    const keys = Object.keys(light).sort();
    expect(Object.keys(dark).sort()).toEqual(keys);
    expect(Object.keys(highContrast).sort()).toEqual(keys);
  });

  it('high contrast follows section 2.3', () => {
    expect(highContrast.ink600).toBe(color.light.ink900);
    expect(highContrast.line).toBe(color.light.lineStrong);
  });

  it('names tokens as the Design Doc does', () => {
    expect(tokenName('surface2')).toBe('surface-2');
    expect(tokenName('ink900')).toBe('ink-900');
    expect(tokenName('coveredDot')).toBe('covered-dot');
    expect(tokenName('highlight400')).toBe('highlight-400');
  });
});

describe('tailwind preset', () => {
  it('maps every palette key to a CSS variable', () => {
    const colors = preset.theme.colors;
    expect(colors['surface-2']).toBe('rgb(var(--color-surface-2) / <alpha-value>)');
    expect(colors['brand-start']).toBe('#23854A');
  });

  it('uses px for spacing and type', () => {
    expect(preset.theme.spacing['5']).toBe('20px');
    expect(preset.theme.fontSize['metric-xl']).toEqual([
      '56px',
      { lineHeight: '60px', letterSpacing: '-0.84px', fontWeight: '600' },
    ]);
  });
});

describe('web.css', () => {
  it('is up to date (run `pnpm --filter @sambhal/tokens build:css`)', () => {
    const file = readFileSync(fileURLToPath(new URL('../web.css', import.meta.url)), 'utf8');
    expect(file).toBe(webCss());
  });
});
