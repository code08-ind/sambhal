import { expect, it } from 'vitest';
import { onwards } from './worker';

const to = (q: string) => onwards(new URL(`https://sambhal.example/google?${q}`));

it('passes the code to whoever started', () => {
  expect(to('code=4%2Fa&state=app.12&scope=email')).toBe(
    'sambhal://google?code=4%2Fa&state=app.12',
  );
  expect(to('code=c&state=hi.12')).toBe('/hi/app?code=c&state=hi.12');
  expect(to('error=access_denied&state=en.12')).toBe('/app?state=en.12&error=access_denied');
});

it('goes nowhere else', () => {
  expect(to('code=c&state=https://bad.example')).toBe(
    '/app?code=c&state=https%3A%2F%2Fbad.example',
  );
  expect(to('')).toBe('/app?');
});
