import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the functions’ copy is the same', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  expect(read('../../../supabase/functions/_shared/sentry.ts')).toBe(read('./sentry.ts'));
});
