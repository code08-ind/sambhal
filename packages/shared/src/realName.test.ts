import { describe, expect, it } from 'vitest';
import { isRealName } from './realName';

describe('isRealName', () => {
  it.each([
    'AC',
    'TV',
    'LG Washing Machine FHM1408BDL',
    'फ्रिज',
    '55" TV',
    'boAt Airdopes 141',
    'Mixer',
    'Jwewls',
    'HP Laptop',
    'Amit',
  ])('takes %s', (s) => expect(isRealName(s)).toBe(true));
  it.each([
    '',
    '  ',
    '...',
    '1234',
    'a',
    'aaaa',
    'asdf',
    'qwerty',
    'sdfkjh',
    '@@@@',
    'zzzzzz bill',
  ])('refuses "%s"', (s) => expect(isRealName(s)).toBe(false));
});
