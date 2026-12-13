import { themeVars, themes, type Palette } from './themes';

function block(selector: string, palette: Palette, indent = ''): string {
  const lines = Object.entries(themeVars(palette)).map(([k, v]) => `${indent}  ${k}: ${v};`);
  return `${indent}${selector} {\n${lines.join('\n')}\n${indent}}\n`;
}

/**
 * CSS for the web app. With no data-theme it follows the system setting (FR-SET-3);
 * data-theme="light" | "dark" | "high-contrast" overrides it.
 */
export function webCss(): string {
  return [
    '/* Generated from src/themes.ts by scripts/build-web-css.ts. Do not edit by hand. */\n',
    block(':root', themes.light),
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme])', themes.dark, '  ')}}\n`,
    block(':root[data-theme="dark"]', themes.dark),
    block(':root[data-theme="high-contrast"]', themes.highContrast),
  ].join('\n');
}
