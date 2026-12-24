import { describe, expect, it } from 'vitest';
import { isJunk, isRealName } from './realName';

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
    'M31',
    'S24',
    'घी',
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

it.each(['3M', '24x7 Store', 'V', '1mg', 'घी'])('isJunk lets %s through', (s) =>
  expect(isJunk(s)).toBe(false),
);
it.each(['1234567890', '😀😀', 'asdfghjkl', 'zzzz'])('isJunk catches %s', (s) =>
  expect(isJunk(s)).toBe(true),
);
