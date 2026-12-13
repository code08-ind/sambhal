// Writes web.css: the theme variables for the web app. Run `pnpm --filter @sambhal/tokens build:css`
// after changing a colour; a test fails if web.css is out of date.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { webCss } from '../src/web-css';

const target = fileURLToPath(new URL('../web.css', import.meta.url));
writeFileSync(target, webCss());
console.log(`Wrote ${target}`);
