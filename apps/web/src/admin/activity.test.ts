import { expect, test } from 'vitest';
import { detailIn } from './Activity';
import { adminText } from './text';

test('says what was changed in the reader’s language', () => {
  const release = {
    action: 'release',
    detail: 'ios: 0.0.2, oldest 0.0.1 (was 0.0.1, oldest 0.0.1)',
  };
  expect(detailIn(adminText.en, release)).toMatch(/: 0\.0\.2, oldest 0\.0\.1 \(was 0\.0\.1/);
  expect(detailIn(adminText.hi, release)).not.toMatch(/oldest|was/);
  const first = { action: 'release', detail: 'android: 1.0.0, oldest 1.0.0 (was -, oldest -)' };
  expect(detailIn(adminText.en, first)).toBe('Android: 1.0.0, oldest 1.0.0');
  const warranty = { action: 'warranty_save', detail: 'appliance, LG, 24 months' };
  expect(detailIn(adminText.en, warranty)).toBe('Appliance, LG, 24 months');
  expect(detailIn(adminText.hi, warranty)).toBe('उपकरण, LG, 24 महीने');
  // Anything else stays as it was written down
  expect(detailIn(adminText.hi, { action: 'centre_save', detail: 'LG, 1800' })).toBe('LG, 1800');
  expect(detailIn(adminText.hi, { action: 'release', detail: 'odd' })).toBe('odd');
});
