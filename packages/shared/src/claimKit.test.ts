import { describe, expect, it } from 'vitest';
import { brandOf, shortBrand } from './claimKit';

const of = (name: string, brand: string | null = null, store_name: string | null = null) =>
  brandOf({ name, brand, store_name });

describe('brandOf', () => {
  it('uses the brand, or one in the name', () => {
    expect(of('Fridge', ' Samsung ')).toBe('Samsung');
    expect(of('LG Washing Machine')).toBe('LG');
    expect(of('Old voltas AC')).toBe('Voltas');
    expect(of('New Maruti Suzuki Swift')).toBe('Maruti Suzuki');
  });
  it('never takes a first word it does not know as a brand', () => {
    expect(of('Morphy Richards kettle')).toBe('Morphy Richards');
    expect(of('Study table')).toBe('');
    expect(of('Passport Amit')).toBe('');
  });
  it('writes to the shop when the name says nothing', () => {
    expect(of('Old Mixer', null, 'Croma')).toBe('Croma');
    expect(of('Fridge', null, 'Vijay Sales')).toBe('Vijay Sales');
    expect(of('No price no date', null, 'Croma')).toBe('Croma');
    expect(of('Old Mixer')).toBe(''); // nothing is known
  });
});

it('says a brand the short way, without its company words', () => {
  expect(shortBrand('LG Electronics India Pvt. Ltd.')).toBe('LG');
  expect(shortBrand('Whirlpool of India')).toBe('Whirlpool');
  expect(shortBrand(' Bajaj Electricals ')).toBe('Bajaj Electricals');
  expect(shortBrand('India')).toBe('India');
});
