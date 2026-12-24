import { describe, expect, it } from 'vitest';
import { planDay } from './plans';

describe('planDay', () => {
  it('a period that ends at midnight in India renews on the new day, or ends on the day before', () => {
    expect(planDay('2027-01-23T18:30:00+00:00', true)).toBe('2027-01-24');
    expect(planDay('2027-01-23T18:30:00+00:00', false)).toBe('2027-01-23');
  });
  it('in the middle of a day it is that day', () => {
    expect(planDay('2027-01-23T10:00:00Z', true)).toBe('2027-01-23');
    expect(planDay('2027-01-23T10:00:00Z', false)).toBe('2027-01-23');
  });
});
