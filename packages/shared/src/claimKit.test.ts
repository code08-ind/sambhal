import { describe, expect, it } from 'vitest';
import { brandOf } from './claimKit';

const of = (name: string, brand: string | null = null, store_name: string | null = null) =>
  brandOf({ name, brand, store_name });

describe('brandOf', () => {
  it('uses the brand, or one in the name', () => {
    expect(of('Fridge', ' Samsung ')).toBe('Samsung');
    expect(of('LG Washing Machine')).toBe('LG');
    expect(of('Old voltas AC')).toBe('Voltas');
    expect(of('New Maruti Suzuki Swift')).toBe('Maruti Suzuki');
  });
  it('takes a first word that could be a brand it does not know', () => {
    expect(of('Morphy Richards kettle')).toBe('Morphy');
  });
  it('writes to the shop when the name says nothing', () => {
    expect(of('Old Mixer', null, 'Croma')).toBe('Croma');
    expect(of('Fridge', null, 'Vijay Sales')).toBe('Vijay Sales');
    expect(of('No price no date', null, 'Croma')).toBe('Croma');
    expect(of('Old Mixer')).toBe('Old'); // nothing better is known
  });
});
